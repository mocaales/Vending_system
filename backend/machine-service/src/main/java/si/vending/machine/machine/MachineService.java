package si.vending.machine.machine;

import jakarta.persistence.criteria.Predicate;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import si.vending.machine.core.ApiException;
import si.vending.machine.core.FieldValidationException;
import si.vending.machine.core.Page;
import si.vending.machine.machine.MachineDtos.KeyCreated;
import si.vending.machine.machine.MachineDtos.KeyIn;
import si.vending.machine.machine.MachineDtos.KeyList;
import si.vending.machine.machine.MachineDtos.KeyOut;
import si.vending.machine.machine.MachineDtos.MachineCreate;
import si.vending.machine.machine.MachineDtos.MachineCreated;
import si.vending.machine.machine.MachineDtos.MachineKeyVerifyOut;
import si.vending.machine.machine.MachineDtos.MachineOut;
import si.vending.machine.machine.MachineDtos.MachineStatusIn;
import si.vending.machine.machine.MachineDtos.MachineUpdate;

@Service
public class MachineService {

  private static final Logger LOG = LoggerFactory.getLogger(MachineService.class);

  private final MachineRepository machines;
  private final MachineKeyRepository keys;
  private final InventoryClient inventory;
  private final TransactionTemplate tx;

  public MachineService(
      MachineRepository machines,
      MachineKeyRepository keys,
      InventoryClient inventory,
      PlatformTransactionManager transactionManager) {
    this.machines = machines;
    this.keys = keys;
    this.inventory = inventory;
    this.tx = new TransactionTemplate(transactionManager);
  }

  private static final int MAX_SERVICE_DAYS = 90;

  private static Instant now() {
    return Instant.now().truncatedTo(ChronoUnit.MICROS);
  }

  private static ApiException notFound() {
    return new ApiException(HttpStatus.NOT_FOUND, "MACHINE_NOT_FOUND", "Machine not found.");
  }

  private static ApiException retired() {
    return new ApiException(
        HttpStatus.CONFLICT, "MACHINE_RETIRED", "A retired machine cannot be changed.");
  }

  @Transactional
  public MachineCreated create(MachineCreate in) {
    if (machines.existsByCode(in.code())) {
      throw codeTaken();
    }
    Instant now = now();
    List<Slot> slots = in.slots().stream().map(s -> new Slot(s.slotCode(), s.label())).toList();
    Machine machine =
        new Machine(
            UUID.randomUUID(),
            in.code(),
            in.name(),
            in.address(),
            in.latitude(),
            in.longitude(),
            slots,
            now);
    try {
      machines.saveAndFlush(machine);
    } catch (DataIntegrityViolationException e) {
      if (isCodeConstraint(e)) {
        throw codeTaken(); // lost a race with another create of the same code
      }
      throw e;
    }
    String secret = MachineKeys.generate();
    MachineKey key =
        new MachineKey(
            UUID.randomUUID(),
            machine.id(),
            MachineKeys.hash(secret),
            MachineKeys.hint(secret),
            null,
            now);
    keys.save(key);
    LOG.info("Machine {} created, key {} issued", machine.id(), key.id());
    return MachineCreated.of(MachineOut.of(machine), secret, key.id());
  }

  private static boolean isCodeConstraint(Throwable e) {
    for (Throwable t = e; t != null; t = t.getCause()) {
      if (t instanceof org.hibernate.exception.ConstraintViolationException c
          && c.getConstraintName() != null
          && c.getConstraintName().toLowerCase(Locale.ROOT).contains("machines_code_key")) {
        return true;
      }
    }
    return false;
  }

  private static ApiException codeTaken() {
    return new ApiException(
        HttpStatus.CONFLICT, "MACHINE_CODE_TAKEN", "Another machine already uses this code.");
  }

  @Transactional(readOnly = true)
  public MachineOut get(UUID id) {
    return MachineOut.of(machines.findById(id).orElseThrow(MachineService::notFound));
  }

  @Transactional(readOnly = true)
  public Page<MachineOut> list(
      MachineStatus status, double[] bbox, String q, int limit, int offset) {
    Specification<Machine> spec = (root, query, cb) -> cb.conjunction();
    if (status != null) {
      spec = spec.and((root, query, cb) -> cb.equal(root.get("status"), status));
    } else {
      spec = spec.and((root, query, cb) -> cb.notEqual(root.get("status"), MachineStatus.RETIRED));
    }
    if (bbox != null) {
      spec =
          spec.and((root, query, cb) ->
              cb.and(
                  cb.between(root.<Double>get("longitude"), bbox[0], bbox[2]),
                  cb.between(root.<Double>get("latitude"), bbox[1], bbox[3])));
    }
    if (q != null && !q.isEmpty()) {
      String pattern = "%" + escapeLike(q.toLowerCase(Locale.ROOT)) + "%";
      spec =
          spec.and((root, query, cb) -> {
            List<Predicate> any = new ArrayList<>();
            for (String field : List.of("code", "name", "address")) {
              any.add(cb.like(cb.lower(root.get(field)), pattern, '\\'));
            }
            return cb.or(any.toArray(Predicate[]::new));
          });
    }
    org.springframework.data.domain.Page<Machine> result =
        machines.findAll(
            spec, new OffsetPageRequest(limit, offset, Sort.by("code").and(Sort.by("id"))));
    return new Page<>(
        result.getContent().stream().map(MachineOut::of).toList(),
        result.getTotalElements(),
        limit,
        offset);
  }

  private static String escapeLike(String text) {
    return text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
  }

  @Transactional
  public MachineOut update(UUID id, MachineUpdate in) {
    Machine machine = machines.findForUpdate(id).orElseThrow(MachineService::notFound);
    if (machine.status() == MachineStatus.RETIRED) {
      throw retired();
    }
    machine.replaceDetails(in.name(), in.address(), in.latitude(), in.longitude(), now());
    return MachineOut.of(machine);
  }

  @Transactional
  public MachineOut setStatus(UUID id, MachineStatusIn in) {
    MachineStatus target = in.status();
    Instant now = now();
    // Blank reason counts as no reason.
    String reason = in.reason() == null || in.reason().isBlank() ? null : in.reason().strip();
    Instant until = in.serviceUntil();
    if (target != MachineStatus.SERVICE) {
      if (in.reason() != null) {
        throw new FieldValidationException("reason", "Allowed only with status SERVICE.");
      }
      if (until != null) {
        throw new FieldValidationException("serviceUntil", "Allowed only with status SERVICE.");
      }
    } else if (until != null
        && (!until.isAfter(now) || until.isAfter(now.plus(MAX_SERVICE_DAYS, ChronoUnit.DAYS)))) {
      throw new FieldValidationException(
          "serviceUntil", "Must be in the future and at most " + MAX_SERVICE_DAYS + " days ahead.");
    }
    Machine machine = machines.findForUpdate(id).orElseThrow(MachineService::notFound);
    if (machine.status() == MachineStatus.RETIRED) {
      throw retired();
    }
    if (target == MachineStatus.RETIRED) {
      throw new ApiException(
          HttpStatus.CONFLICT,
          "INVALID_STATE_TRANSITION",
          "Use DELETE /v1/machines/{id} to retire a machine.");
    }
    if (machine.status() != target) {
      LOG.info("Machine {} status {} -> {}", id, machine.status(), target);
      machine.changeStatus(target, now);
    }
    if (target == MachineStatus.SERVICE) {
      machine.replaceServiceInfo(
          reason, until == null ? null : until.truncatedTo(ChronoUnit.MICROS), now);
    }
    return MachineOut.of(machine);
  }

  /**
   * Retires a machine: refused while Inventory still holds stock for it; revokes all its keys.
   * Repeating the call is a no-op and does not ask Inventory. The Inventory call runs outside any
   * database transaction.
   */
  public void retire(UUID id) {
    MachineStatus current =
        tx.execute(
            s -> machines.findById(id).map(Machine::status).orElseThrow(MachineService::notFound));
    if (current == MachineStatus.RETIRED) {
      return;
    }
    if (inventory.hasStock(id)) {
      throw new ApiException(
          HttpStatus.CONFLICT,
          "MACHINE_HAS_STOCK",
          "Inventory still holds stock for this machine.");
    }
    tx.executeWithoutResult(s -> {
      Machine machine = machines.findForUpdate(id).orElseThrow(MachineService::notFound);
      if (machine.status() == MachineStatus.RETIRED) {
        return;
      }
      Instant now = now();
      machine.changeStatus(MachineStatus.RETIRED, now);
      keys.revokeAll(id, now);
      LOG.info("Machine {} retired, keys revoked", id);
    });
  }

  private static final int MAX_ACTIVE_KEYS = 3;

  /** Issues a key; the machine row is locked so parallel requests cannot exceed the limit. */
  @Transactional
  public KeyCreated createKey(UUID machineId, KeyIn in) {
    Machine machine = machines.findForUpdate(machineId).orElseThrow(MachineService::notFound);
    if (machine.status() == MachineStatus.RETIRED) {
      throw retired();
    }
    if (keys.countByMachineIdAndStatus(machineId, KeyStatus.ACTIVE) >= MAX_ACTIVE_KEYS) {
      throw new ApiException(
          HttpStatus.CONFLICT,
          "KEY_LIMIT_REACHED",
          "A machine can have at most " + MAX_ACTIVE_KEYS + " active keys.");
    }
    String secret = MachineKeys.generate();
    MachineKey key =
        new MachineKey(
            UUID.randomUUID(),
            machineId,
            MachineKeys.hash(secret),
            MachineKeys.hint(secret),
            in == null ? null : in.label(),
            now());
    keys.save(key);
    LOG.info("Key {} issued for machine {}", key.id(), machineId);
    return KeyCreated.of(key, secret);
  }

  @Transactional(readOnly = true)
  public KeyList listKeys(UUID machineId) {
    if (!machines.existsById(machineId)) {
      throw notFound();
    }
    return new KeyList(
        keys.findByMachineIdOrderByCreatedAtAscIdAsc(machineId).stream().map(KeyOut::of).toList());
  }

  @Transactional
  public void revokeKey(UUID machineId, UUID keyId) {
    if (!machines.existsById(machineId)) {
      throw notFound();
    }
    MachineKey key =
        keys.findByIdAndMachineId(keyId, machineId)
            .orElseThrow(
                () -> new ApiException(HttpStatus.NOT_FOUND, "KEY_NOT_FOUND", "Key not found."));
    boolean wasActive = key.status() == KeyStatus.ACTIVE;
    key.revoke(now());
    if (wasActive) {
      LOG.info("Key {} revoked for machine {}", keyId, machineId);
    }
  }

  /** Resolves an active key of a non-retired machine; every failure looks the same. */
  @Transactional(readOnly = true)
  public MachineKeyVerifyOut verifyKey(String secret) {
    return keys.findByKeyHash(MachineKeys.hash(secret))
        .filter(k -> k.status() == KeyStatus.ACTIVE)
        .flatMap(k -> machines.findById(k.machineId()))
        .filter(m -> m.status() != MachineStatus.RETIRED)
        .map(m -> new MachineKeyVerifyOut(m.id(), m.status()))
        .orElseThrow(() ->
            new ApiException(
                HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED", "Invalid or missing credentials."));
  }
}
