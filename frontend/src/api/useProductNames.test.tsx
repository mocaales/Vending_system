import { render, screen } from "@testing-library/react";
import { fakeGateway, gatewayError } from "../test/fakeGateway";
import { resetProductNames, useProductNames } from "./useProductNames";

const Name = ({ id }: { id: string }) => <span>{useProductNames([id])[id]}</span>;

describe("useProductNames", () => {
  beforeEach(() => resetProductNames());

  it("a failed lookup is not cached: the next mount loads the name again", async () => {
    fakeGateway({ "GET /api/v1/products/p1": [503, gatewayError("UNAVAILABLE")] });
    const first = render(<Name id="p1" />);
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 0));
    first.unmount();

    fakeGateway({
      "GET /api/v1/products/p1": [200, { id: "p1", name: "Mleko 1 l", status: "ACTIVE" }],
    });
    render(<Name id="p1" />);
    expect(await screen.findByText("Mleko 1 l")).toBeVisible();
  });
});
