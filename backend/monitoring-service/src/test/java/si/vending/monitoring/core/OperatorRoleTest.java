package si.vending.monitoring.core;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.mvc.method.RequestMappingInfo;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;
import si.vending.monitoring.core.support.AbstractApiTest;
import si.vending.monitoring.core.support.Http;
import si.vending.monitoring.core.support.OperatorTokens;

/** Operator role from the JWT: ADMIN may write, VIEWER may only read, no or unknown role is 401. */
class OperatorRoleTest extends AbstractApiTest {
  private static final String ID = "2f0e3c1a-7b9d-4c55-8a1e-6d4b9f0c3e21";

  @Autowired RequestMappingHandlerMapping mapping;

  private Http.Response call(String method, String path, String bearer) {
    return Http.send(
        port,
        method,
        path,
        null,
        "X-Service-Token",
        GATEWAY_TOKEN,
        "X-Operator-Id",
        ID,
        "Authorization",
        bearer);
  }

  @Test
  void adminWrites() {
    assertThat(call("POST", "/test/operator-write", OperatorTokens.bearer(ID, "ADMIN")).status())
        .isEqualTo(200);
  }

  @Test
  void viewerReads() {
    assertThat(call("GET", "/test/operator-read", OperatorTokens.bearer(ID, "VIEWER")).status())
        .isEqualTo(200);
  }

  @Test
  void viewerCannotUseHeadOnOperatorRoutes() {
    assertThat(call("HEAD", "/test/operator-read", OperatorTokens.bearer(ID, "VIEWER")).status())
        .isEqualTo(403);
  }

  @Test
  void viewerCannotWrite() {
    assertError(
        call("POST", "/test/operator-write", OperatorTokens.bearer(ID, "VIEWER")),
        403,
        "ROLE_FORBIDDEN");
  }

  @ParameterizedTest
  @NullSource
  @ValueSource(strings = {"OWNER", "admin", ""})
  void missingOrUnknownRoleIsInvalid(String role) {
    assertError(
        call("GET", "/test/operator-read", OperatorTokens.bearer(ID, role)), 401, "TOKEN_INVALID");
  }

  @Test
  void roleOfNonStringTypeIsInvalid() {
    String token =
        OperatorTokens.token(
            "HS256",
            "{\"sub\":\"" + ID + "\",\"role\":1,\"iat\":1,\"exp\":4102444800}",
            OperatorTokens.SECRET);
    assertError(call("GET", "/test/operator-read", "Bearer " + token), 401, "TOKEN_INVALID");
  }

  /** Every operator write route of the service (not only the test route) refuses a VIEWER. */
  @Test
  void viewerIsForbiddenOnEveryOperatorWriteRoute() {
    List<String> checked = new ArrayList<>();
    List<String> wrong = new ArrayList<>();
    for (Map.Entry<RequestMappingInfo, HandlerMethod> entry :
        mapping.getHandlerMethods().entrySet()) {
      HandlerMethod handler = entry.getValue();
      AllowedCallers allowed =
          AnnotatedElementUtils.findMergedAnnotation(handler.getMethod(), AllowedCallers.class);
      if (allowed == null) {
        allowed =
            AnnotatedElementUtils.findMergedAnnotation(handler.getBeanType(), AllowedCallers.class);
      }
      if (allowed == null || !allowed.operator()) continue;
      for (RequestMethod method : entry.getKey().getMethodsCondition().getMethods()) {
        if (method == RequestMethod.GET) continue;
        for (String pattern : entry.getKey().getPathPatternsCondition().getPatternValues()) {
          String path = pattern.replaceAll("\\{[^}/]+}", ID);
          String name = method + " " + path;
          checked.add(name);
          Http.Response response = call(method.name(), path, OperatorTokens.bearer(ID, "VIEWER"));
          if (response.status() != 403 || !"ROLE_FORBIDDEN".equals(response.json().get("code"))) {
            wrong.add(name + " -> " + response.status());
          }
        }
      }
    }
    assertThat(checked).as("walk saw the business write routes").hasSizeGreaterThan(3);
    assertThat(wrong).as("write routes a VIEWER can reach").isEmpty();
  }
}
