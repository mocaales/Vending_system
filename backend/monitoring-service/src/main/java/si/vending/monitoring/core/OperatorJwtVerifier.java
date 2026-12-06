package si.vending.monitoring.core;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.crypto.MACVerifier;
import com.nimbusds.jwt.SignedJWT;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;

/** Independently verifies operator JWTs before any identity is trusted. */
public final class OperatorJwtVerifier {
  private static final Pattern UUID_PATTERN =
      Pattern.compile(
          "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$");
  private final byte[] secret;

  /** Operator roles; {@code VIEWER} may only read. */
  public enum Role {
    ADMIN,
    VIEWER
  }

  /** The verified identity of an operator token. */
  public record Operator(UUID subject, Role role) {}

  public OperatorJwtVerifier(String secret) {
    if (secret == null || secret.isBlank() || secret.getBytes(StandardCharsets.UTF_8).length < 32)
      throw new IllegalStateException("JWT_SECRET must contain at least 32 UTF-8 bytes.");
    this.secret = secret.getBytes(StandardCharsets.UTF_8);
  }

  public Operator verify(String authorization) {
    if (authorization == null || !authorization.startsWith("Bearer "))
      throw new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED", "Missing bearer token.");
    try {
      SignedJWT jwt = SignedJWT.parse(authorization.substring(7));
      if (!JWSAlgorithm.HS256.equals(jwt.getHeader().getAlgorithm())
          || !jwt.verify(new MACVerifier(secret))) throw invalid();
      var claims = jwt.getPayload().toJSONObject();
      if (claims == null
          || !(claims.get("sub") instanceof String sub)
          || !UUID_PATTERN.matcher(sub).matches()
          || !(claims.get("iat") instanceof Number iat)
          || !(claims.get("exp") instanceof Number exp)
          || !Double.isFinite(iat.doubleValue())
          || !Double.isFinite(exp.doubleValue())) throw invalid();
      UUID subject = UUID.fromString(sub);
      if (exp.doubleValue() <= nowSeconds())
        throw new ApiException(HttpStatus.UNAUTHORIZED, "TOKEN_EXPIRED", "Token expired.");
      Role role = claims.get("role") instanceof String r ? parseRole(r) : null;
      if (role == null) throw invalid();
      return new Operator(subject, role);
    } catch (ApiException e) {
      throw e;
    } catch (Exception e) {
      throw invalid();
    }
  }

  private static Role parseRole(String value) {
    for (Role role : Role.values()) {
      if (role.name().equals(value)) return role;
    }
    return null;
  }

  private static double nowSeconds() {
    Instant now = Instant.now();
    return now.getEpochSecond() + now.getNano() / 1_000_000_000.0;
  }

  private static ApiException invalid() {
    return new ApiException(HttpStatus.UNAUTHORIZED, "TOKEN_INVALID", "Invalid token.");
  }
}
