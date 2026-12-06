package si.vending.machine.core;

/** A check the API itself makes on one request field; answered as 422 VALIDATION_ERROR. */
public class FieldValidationException extends RuntimeException {

  private final String field;

  public FieldValidationException(String field, String issue) {
    super(issue);
    this.field = field;
  }

  public String field() {
    return field;
  }
}
