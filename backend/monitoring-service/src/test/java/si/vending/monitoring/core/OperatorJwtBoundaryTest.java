package si.vending.monitoring.core;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import si.vending.monitoring.core.support.AbstractApiTest;
import si.vending.monitoring.core.support.OperatorTokens;

class OperatorJwtBoundaryTest extends AbstractApiTest {
  private static final String ID = "2f0e3c1a-7b9d-4c55-8a1e-6d4b9f0c3e21";

  @Test
  void valid() {
    assertThat(
            get(
                    "/v1/alerts",
                    "X-Service-Token",
                    GATEWAY_TOKEN,
                    "X-Operator-Id",
                    ID,
                    "Authorization",
                    OperatorTokens.bearer(ID))
                .status())
        .isEqualTo(200);
  }

  @Test
  void missing() {
    assertError(
        get("/v1/alerts", "X-Service-Token", GATEWAY_TOKEN, "X-Operator-Id", ID),
        401,
        "UNAUTHENTICATED");
  }

  @Test
  void duplicate() {
    String auth = OperatorTokens.bearer(ID);
    assertError(
        get(
            "/v1/alerts",
            "X-Service-Token",
            GATEWAY_TOKEN,
            "X-Operator-Id",
            ID,
            "Authorization",
            auth,
            "Authorization",
            auth),
        401,
        "UNAUTHENTICATED");
  }

  @Test
  void nonBearer() {
    rejected("Basic abc", "UNAUTHENTICATED");
  }

  @Test
  void expired() {
    rejected(signed("HS256", claims(ID, "1", "1"), OperatorTokens.SECRET), "TOKEN_EXPIRED");
  }

  @Test
  void badSignatureBeforeExpiry() {
    rejected(
        signed("HS256", claims(ID, "1", "1"), "another-test-secret-32-characters-long"),
        "TOKEN_INVALID");
  }

  @Test
  void wrongSubject() {
    rejected(OperatorTokens.bearer("00000000-0000-0000-0000-000000000000"), "TOKEN_INVALID");
  }

  @Test
  void tampered() {
    rejected(OperatorTokens.bearer(ID).replace(".ey", ".ex"), "TOKEN_INVALID");
  }

  @ParameterizedTest
  @ValueSource(strings = {"none", "HS512"})
  void wrongAlgorithm(String alg) {
    rejected(signed(alg, claims(ID, "1", "4102444800"), OperatorTokens.SECRET), "TOKEN_INVALID");
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "{}",
        "{\"sub\":5,\"iat\":1,\"exp\":4102444800}",
        "{\"sub\":\"1-1-1-1-1\",\"iat\":1,\"exp\":4102444800}",
        "{\"sub\":\"2f0e3c1a-7b9d-4c55-8a1e-6d4b9f0c3e21\",\"exp\":4102444800}",
        "{\"sub\":\"2f0e3c1a-7b9d-4c55-8a1e-6d4b9f0c3e21\",\"iat\":1}"
      })
  void invalidClaims(String json) {
    rejected(signed("HS256", json, OperatorTokens.SECRET), "TOKEN_INVALID");
  }

  @ParameterizedTest
  @ValueSource(strings = {"null", "\"1\"", "true", "[]", "{}"})
  void wrongNumericTypes(String value) {
    rejected(
        signed("HS256", claims(ID, value, "4102444800"), OperatorTokens.SECRET), "TOKEN_INVALID");
    rejected(signed("HS256", claims(ID, "1", value), OperatorTokens.SECRET), "TOKEN_INVALID");
  }

  private static String claims(String sub, String iat, String exp) {
    return "{\"sub\":\"" + sub + "\",\"iat\":" + iat + ",\"exp\":" + exp + "}";
  }

  private static String signed(String alg, String claims, String secret) {
    return "Bearer " + OperatorTokens.token(alg, claims, secret);
  }

  private void rejected(String auth, String code) {
    assertError(
        get(
            "/v1/alerts",
            "X-Service-Token",
            GATEWAY_TOKEN,
            "X-Operator-Id",
            ID,
            "Authorization",
            auth),
        401,
        code);
  }
}
