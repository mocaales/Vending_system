package si.vending.monitoring.core.support;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

public final class OperatorTokens {
  public static final String SECRET = "test-only-jwt-secret-at-least-32-bytes-long";

  public static String bearer(String sub) {
    return bearer(sub, "ADMIN");
  }

  /** A valid token for {@code sub}; a {@code null} role leaves the {@code role} claim out. */
  public static String bearer(String sub, String role) {
    String roleClaim = role == null ? "" : "\"role\":\"" + role + "\",";
    return "Bearer "
        + token(
            "HS256",
            "{\"sub\":\""
                + sub
                + "\",\"name\":\"Test operator\","
                + roleClaim
                + "\"iat\":1,\"exp\":4102444800}",
            SECRET);
  }

  public static String token(String alg, String payload, String secret) {
    try {
      var encoder = Base64.getUrlEncoder().withoutPadding();
      String input =
          encoder.encodeToString(("{\"alg\":\"" + alg + "\"}").getBytes(StandardCharsets.UTF_8))
              + "."
              + encoder.encodeToString(payload.getBytes(StandardCharsets.UTF_8));
      if (alg.equals("none")) return input + ".";
      String macAlg = alg.equals("HS512") ? "HmacSHA512" : "HmacSHA256";
      var mac = Mac.getInstance(macAlg);
      mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), macAlg));
      return input
          + "."
          + encoder.encodeToString(mac.doFinal(input.getBytes(StandardCharsets.UTF_8)));
    } catch (Exception e) {
      throw new IllegalStateException(e);
    }
  }

  private OperatorTokens() {}
}
