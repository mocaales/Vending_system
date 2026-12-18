package si.vending.statusmonitor.core;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

/** While the schema is still being created the data calls answer 503, not a SQL error. */
class StartupGateTest {

  @Test
  void answers503UntilTheMigrationIsDone() throws Exception {
    boolean[] done = {false};
    StartupGateInterceptor gate = new StartupGateInterceptor(() -> done[0]);
    MockHttpServletRequest request = new MockHttpServletRequest("GET", "/status");
    MockHttpServletResponse response = new MockHttpServletResponse();

    assertThatThrownBy(() -> gate.preHandle(request, response, new Object()))
        .isInstanceOf(DependencyUnavailableException.class);

    done[0] = true;
    assertThat(gate.preHandle(request, response, new Object())).isTrue();
  }
}
