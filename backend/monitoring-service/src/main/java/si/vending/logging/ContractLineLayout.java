package si.vending.logging;

import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.CoreConstants;
import ch.qos.logback.core.LayoutBase;

/** Console layout: the contract line, one record per line. */
public class ContractLineLayout extends LayoutBase<ILoggingEvent> {

  private String service = "app";

  public void setService(String service) {
    this.service = service;
  }

  @Override
  public String doLayout(ILoggingEvent event) {
    return LogFormat.line(event, service) + CoreConstants.LINE_SEPARATOR;
  }
}
