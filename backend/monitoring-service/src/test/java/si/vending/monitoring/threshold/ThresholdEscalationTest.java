package si.vending.monitoring.threshold;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import si.vending.monitoring.core.support.Http;

/** #147: the optional {@code escalationMinutes} threshold (null = off, otherwise 5..1440). */
class ThresholdEscalationTest extends ThresholdApiTest {

  private static String withEscalation(String value) {
    return validBody().replaceFirst("}$", ",\"escalationMinutes\":" + value + "}");
  }

  @Test
  void defaultIsNullAndFieldIsAlwaysPresent() {
    Http.Response response = getThresholds(newMachine());

    assertThat(response.json()).containsKey("escalationMinutes");
    assertThat(response.json().get("escalationMinutes")).isNull();
  }

  @Test
  void putStoresTheValueAndGetReturnsIt() {
    String machine = newMachine();

    assertThat(putThresholds(machine, withEscalation("30")).json())
        .containsEntry("escalationMinutes", 30);
    assertThat(getThresholds(machine).json()).containsEntry("escalationMinutes", 30);
  }

  @Test
  void valuesOutsideTheRangeOrNotIntegersAreRejectedWith422() {
    String machine = newMachine();
    for (String bad : new String[] {"4", "1441", "0", "-5", "\"x\"", "30.5", "true"}) {
      assertError(putThresholds(machine, withEscalation(bad)), 422, "VALIDATION_ERROR");
    }
    assertThat(putThresholds(machine, withEscalation("5")).status()).isEqualTo(200);
    assertThat(putThresholds(machine, withEscalation("1440")).status()).isEqualTo(200);
  }

  @Test
  void putWithoutTheFieldOrWithNullTurnsEscalationOff() {
    String machine = newMachine();
    putThresholds(machine, withEscalation("30"));

    assertThat(putThresholds(machine, validBody()).json().get("escalationMinutes")).isNull();

    putThresholds(machine, withEscalation("30"));
    assertThat(putThresholds(machine, withEscalation("null")).json().get("escalationMinutes"))
        .isNull();
  }

  @Test
  void deleteResetsEscalationToNull() {
    String machine = newMachine();
    putThresholds(machine, withEscalation("30"));

    assertThat(deleteThresholds(machine).status()).isEqualTo(204);

    assertThat(getThresholds(machine).json().get("escalationMinutes")).isNull();
  }
}
