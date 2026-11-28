import { render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { formatDateOnly } from "@/lib/datetime";
import { server } from "@/test/api-mock";
import {
  QUOTATION_ID,
  definitionsFixture,
  quotationHandlers,
  quotationFixture,
} from "@/test/quotation-mock";
import { QuotationDetail } from "./QuotationDetail";
afterEach(() => vi.useRealTimers());
async function renderDetail(
  overrides: Parameters<typeof quotationFixture>[0] = {},
  definitions: Parameters<typeof quotationHandlers>[0]["definitions"] = definitionsFixture,
) {
  const { handlers } = quotationHandlers({ quotation: quotationFixture(overrides), definitions });
  server.use(...handlers);
  render(<QuotationDetail id={QUOTATION_ID} />);
  return screen.findByRole("heading", { name: "Interior study" });
}
function card(title: string) {
  return screen.getByRole("heading", { name: title }).closest("section") as HTMLElement;
}
describe("a calculated quotation", () => {
  it("shows product, configuration with display names, price, breakdown and durations", async () => {
    await renderDetail();
    expect(screen.getByText("Sent")).toBeInTheDocument();
    const config = card("Configuration");
    expect(within(config).getByText("Table width")).toBeInTheDocument();
    expect(within(config).getByText("1,200 mm")).toBeInTheDocument();
    expect(within(config).getByText("Wood finish")).toBeInTheDocument();
    expect(within(config).getByText("Oak")).toBeInTheDocument();
    expect(within(config).getByText("Drawer")).toBeInTheDocument();
    expect(within(config).getByText("No")).toBeInTheDocument();
    // Definitions give the order: table width (10), wood finish (20), drawer (30).
    const labels = within(config)
      .getAllByRole("term")
      .map((t) => t.textContent);
    expect(labels).toEqual(["Table width", "Wood finish", "Drawer"]);
    expect(screen.getByText("Total price:").closest("p")).toHaveTextContent("248.60 USD");
    const rows = within(screen.getByRole("table", { name: "Price breakdown" })).getAllByRole("row");
    // Header plus the eight lines as returned, zero lines included.
    expect(rows).toHaveLength(9);
    expect(rows[1]).toHaveTextContent("Materials43.60 USD");
    expect(rows[6]).toHaveTextContent("Overhead0.00 USD");
    expect(rows[8]).toHaveTextContent("Tax0.00 USD");
    const stages = card("Delivery estimate");
    expect(within(stages).getByText("Procurement").nextSibling).toHaveTextContent("0 working days");
    expect(within(stages).getByText("Fabrication").nextSibling).toHaveTextContent("5 working days");
    expect(within(stages).getByText("Assembly").nextSibling).toHaveTextContent("1 working day");
    expect(within(stages).getByText("Packaging").nextSibling).toHaveTextContent("1 working day");
    expect(within(stages).getByText("Transportation").nextSibling).toHaveTextContent(
      "3 working days",
    );
    expect(within(stages).getByText("Total").nextSibling).toHaveTextContent("10 working days");
    expect(within(stages).getByText("December 9, 2026")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "View your order" })).not.toBeInTheDocument();
  });
  it("shows the disclaimer text exactly as the API sent it", async () => {
    const text = "Custom disclaimer from the API (not the default one). Dates may move.";
    await renderDetail({ estimate_disclaimer: text });
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.queryByText(/not a carrier commitment/)).not.toBeInTheDocument();
  });
  it("falls back to raw parameter names and values when definitions cannot be loaded", async () => {
    await renderDetail({}, null);
    const config = card("Configuration");
    const labels = within(config)
      .getAllByRole("term")
      .map((t) => t.textContent);
    // No definitions: sorted by name, raw values.
    expect(labels).toEqual(["has_drawer", "table_width", "wood_finish"]);
    expect(within(config).getByText("1200")).toBeInTheDocument();
    expect(within(config).getByText("oak")).toBeInTheDocument();
    expect(within(config).getByText("No")).toBeInTheDocument();
  });
  it("links to the order when order_id is present", async () => {
    await renderDetail({ order_id: "9d0f8a3c-1111-4222-8333-444455556666", status: "ACCEPTED" });
    expect(screen.getByRole("link", { name: "View your order" })).toHaveAttribute(
      "href",
      "/orders/9d0f8a3c-1111-4222-8333-444455556666",
    );
    expect(screen.getByText("Accepted", { selector: ".badge" })).toBeInTheDocument();
  });
});
describe("numbers are displayed as returned and never recomputed", () => {
  it("shows values that would reveal floating point arithmetic or Number() conversion", async () => {
    await renderDetail({
      // 0.1 + 0.2 is 0.30000000000000004 in floating point, and the amount below does not even fit
      // in a double. The lines do not add up to the total on purpose: the UI must not sum them.
      total_price: { amount: "0.30", currency: "USD" },
      price_breakdown: [
        { label: "Materials", amount: "0.10" },
        { label: "Manufacturing", amount: "0.20" },
        { label: "Margin", amount: "9007199254740993.10" },
        { label: "Tax", amount: "1234567890123456789.12345" },
      ],
      stage_durations: {
        procurement: "0.1",
        fabrication: "0.2",
        assembly: "1",
        packaging: "1",
        transportation: "3",
        // Not the sum of the stages. Shown as is.
        total: "0.30000000000000004",
      },
      estimated_delivery_date: "2026-01-01",
    });
    expect(screen.getByText("Total price:").closest("p")).toHaveTextContent("0.30 USD");
    const table = screen.getByRole("table", { name: "Price breakdown" });
    expect(within(table).getByText("9,007,199,254,740,993.10 USD")).toBeInTheDocument();
    expect(within(table).getByText("1,234,567,890,123,456,789.12345 USD")).toBeInTheDocument();
    expect(within(table).getByText("0.10 USD")).toBeInTheDocument();
    expect(within(table).getByText("0.20 USD")).toBeInTheDocument();
    const stages = card("Delivery estimate");
    expect(within(stages).getByText("Procurement").nextSibling).toHaveTextContent(
      "0.1 working days",
    );
    expect(within(stages).getByText("Total").nextSibling).toHaveTextContent(
      "0.30000000000000004 working days",
    );
    // The date is the API's date, not shifted by the time zone of the browser.
    expect(within(stages).getByText("January 1, 2026")).toBeInTheDocument();
    expect(screen.queryByText(/NaN|Infinity/)).not.toBeInTheDocument();
  });
  it("formats a plain date without changing the day, whatever the time zone", () => {
    expect(formatDateOnly("2026-01-01", "en-US")).toBe("January 1, 2026");
    expect(formatDateOnly("2026-12-31", "en-US")).toBe("December 31, 2026");
    expect(formatDateOnly("not a date", "en-US")).toBe("not a date");
  });
});
describe("estimate unavailable", () => {
  it("says so, shows no date and still shows the disclaimer", async () => {
    await renderDetail({
      status: "REQUIRES_REVIEW",
      estimate_status: "UNAVAILABLE",
      estimated_delivery_date: null,
      stage_durations: null,
      total_price: null,
      price_breakdown: [],
    });
    const estimate = card("Delivery estimate");
    expect(within(estimate).getByText("Estimate unavailable")).toBeInTheDocument();
    expect(within(estimate).queryByText(/Estimated delivery/)).not.toBeInTheDocument();
    expect(within(estimate).queryByLabelText("Working days per stage")).not.toBeInTheDocument();
    expect(within(estimate).getByText(/not a carrier commitment/)).toBeInTheDocument();
    expect(screen.getByText("The price is not available yet.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getByText("We are reviewing your request")).toBeInTheDocument();
  });
  it("says the estimate is not ready while it is pending", async () => {
    await renderDetail({
      status: "CALCULATING",
      estimate_status: "PENDING",
      estimated_delivery_date: null,
      stage_durations: null,
      total_price: null,
      price_breakdown: [],
    });
    expect(screen.getByText("The estimate is not ready yet.")).toBeInTheDocument();
    expect(screen.queryByText("Estimate unavailable")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See the progress" })).toHaveAttribute(
      "href",
      `/quotations/${QUOTATION_ID}/progress`,
    );
  });
});
describe("expiration", () => {
  it("shows the expiry with its time zone and a countdown for a valid quotation", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-26T04:08:24.667895Z"));
    await renderDetail();
    const validity = card("Validity");
    expect(within(validity).getByText("Expires on")).toBeInTheDocument();
    // Date, time and a zone name such as UTC, GMT+1 or EST.
    expect(
      within(validity).getByText(/December \d+, 2026 at \d+:\d{2}\s?[AP]M [A-Z+\-0-9:]+/),
    ).toBeInTheDocument();
    expect(within(validity).getByText("Expires in 7 days 0 hours")).toBeInTheDocument();
    expect(within(validity).queryByText("Expired")).not.toBeInTheDocument();
  });
  it("shows the Expired badge for an EXPIRED quotation", async () => {
    await renderDetail({ status: "EXPIRED" });
    const validity = card("Validity");
    expect(within(validity).getByText("Expired on")).toBeInTheDocument();
    expect(within(validity).getByText("Expired")).toBeInTheDocument();
    expect(within(validity).queryByText(/Expires in/)).not.toBeInTheDocument();
    expect(screen.getByText("Expired", { selector: ".detail-header .badge" })).toBeInTheDocument();
  });
  it("shows the Expired badge when the expiry time has passed on the browser clock", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-03T04:08:24.667895Z"));
    await renderDetail({ status: "SENT" });
    const validity = card("Validity");
    expect(within(validity).getByText("Expired")).toBeInTheDocument();
    expect(within(validity).queryByText(/Expires in/)).not.toBeInTheDocument();
  });
  it("shows the countdown in smaller units close to the expiry", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-03T01:00:00Z"));
    await renderDetail();
    expect(within(card("Validity")).getByText("Expires in 3 hours 8 minutes")).toBeInTheDocument();
  });
  it("does not show a countdown or an expired badge for an accepted quotation", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-06-01T00:00:00Z"));
    await renderDetail({ status: "ACCEPTED" });
    const validity = card("Validity");
    expect(within(validity).queryByText("Expired")).not.toBeInTheDocument();
    expect(within(validity).getByText("Accepted")).toBeInTheDocument();
  });
});
describe("load errors", () => {
  it("shows not found for an unknown quotation", async () => {
    const { handlers } = quotationHandlers({});
    server.use(...handlers);
    render(<QuotationDetail id="00000000-0000-4000-8000-000000000000" />);
    expect(await screen.findByText("Quotation not found")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "My quotations" })).toHaveAttribute(
      "href",
      "/quotations",
    );
  });
});
