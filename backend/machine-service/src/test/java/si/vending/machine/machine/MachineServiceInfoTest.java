package si.vending.machine.machine;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import si.vending.machine.core.support.Http;
import si.vending.machine.machine.support.MachineApiTest;
import si.vending.machine.machine.support.MachineFixtures;

/** #154: reason and planned end of a service stay; only allowed with SERVICE. */
class MachineServiceInfoTest extends MachineApiTest {

  private Http.Response putStatus(String id, String body) {
    return MachineFixtures.put(port, "/v1/machines/" + id + "/status", body, operator());
  }

  private static String in(Instant at) {
    return at.truncatedTo(ChronoUnit.SECONDS).toString();
  }

  private static String service(String reason, Instant until) {
    return "{\"status\":\"SERVICE\",\"reason\":\""
        + reason
        + "\",\"serviceUntil\":\""
        + in(until)
        + "\"}";
  }

  private static String serviceReason(String reason) {
    return "{\"status\":\"SERVICE\",\"reason\":\"" + reason + "\"}";
  }

  @Test
  void serviceWithReasonAndEndIsStoredAndReadBack() {
    String id = newMachine(1);
    Instant until = Instant.now().plus(2, ChronoUnit.DAYS);

    Http.Response response = putStatus(id, service("Cooling repair", until));

    assertThat(response.status()).isEqualTo(200);
    assertThat(response.json().get("statusReason")).isEqualTo("Cooling repair");
    assertThat(Instant.parse((String) response.json().get("serviceUntil")))
        .isEqualTo(until.truncatedTo(ChronoUnit.SECONDS));
    assertThat(getMachine(id).json().get("statusReason")).isEqualTo("Cooling repair");
    Http.Response list = get("/v1/machines?limit=200", operator());
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> items = (List<Map<String, Object>>) list.json().get("items");
    assertThat(items)
        .anyMatch(m -> id.equals(m.get("id")) && "Cooling repair".equals(m.get("statusReason")));
  }

  @Test
  void activeMachineHasNullFields() {
    String id = newMachine(1);

    assertThat(getMachine(id).json()).containsEntry("statusReason", null);
    assertThat(getMachine(id).json()).containsEntry("serviceUntil", null);
  }

  @Test
  void reasonAndEndOnlyWithService() {
    String id = newMachine(1);
    String until = in(Instant.now().plus(1, ChronoUnit.DAYS));

    assertInvalidField(
        putStatus(id, "{\"status\":\"ACTIVE\",\"serviceUntil\":\"" + until + "\"}"),
        "serviceUntil");
    assertInvalidField(putStatus(id, "{\"status\":\"ACTIVE\",\"reason\":\"x\"}"), "reason");
    assertThat(statusOf(id)).isEqualTo("ACTIVE");
  }

  @Test
  void endMustBeInTheFutureWithinNinetyDays() {
    String id = newMachine(1);

    assertInvalidField(
        putStatus(id, service("x", Instant.now().minus(1, ChronoUnit.HOURS))), "serviceUntil");
    assertInvalidField(
        putStatus(id, service("x", Instant.now().plus(91, ChronoUnit.DAYS))), "serviceUntil");
  }

  @Test
  void reasonIsLimitedAndWithoutControlCharacters() {
    String id = newMachine(1);

    assertInvalidField(putStatus(id, serviceReason("a".repeat(201))), "reason");
    assertInvalidField(putStatus(id, serviceReason("a\\nb")), "reason");
    assertThat(putStatus(id, serviceReason("a".repeat(200))).status()).isEqualTo(200);
  }

  @Test
  void changingServiceInfoUpdatesAndBackToActiveClears() {
    String id = newMachine(1);
    putStatus(id, service("First", Instant.now().plus(1, ChronoUnit.DAYS)));

    Http.Response changed = putStatus(id, serviceReason("Second"));
    Http.Response active = putStatus(id, "{\"status\":\"ACTIVE\"}");

    assertThat(changed.json().get("statusReason")).isEqualTo("Second");
    assertThat(changed.json().get("serviceUntil")).isNull();
    assertThat(active.status()).isEqualTo(200);
    assertThat(active.json().get("statusReason")).isNull();
    assertThat(getMachine(id).json().get("serviceUntil")).isNull();
  }

  @Test
  void retiringFromServiceClearsBothFields() {
    String id = newMachine(1);
    putStatus(id, service("Repair", Instant.now().plus(1, ChronoUnit.DAYS)));

    assertThat(retire(id).status()).isEqualTo(204);

    assertThat(statusOf(id)).isEqualTo("RETIRED");
    assertThat(getMachine(id).json().get("statusReason")).isNull();
    assertThat(getMachine(id).json().get("serviceUntil")).isNull();
  }
}
