import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { server } from "@/test/api-mock";
import { ORDER_ID, orderFixture, orderHandlers, orderPage } from "@/test/order-mock";
import { QUOTATION_ID } from "@/test/quotation-mock";
import { OrderDetail } from "./OrderDetail";
import { OrderHistory } from "./OrderHistory";

describe("order history", () => {
  it("lists orders with a status badge, price and a link to the detail", async () => {
    const items = [
      orderFixture({ id: "o-1", status: "IN_PRODUCTION", product_name: "Music box" }),
      orderFixture({ id: "o-2", status: "COMPLETED" }),
      orderFixture({ id: "o-3", status: "CANCELLED" }),
      orderFixture({ id: "o-4", status: "RESERVATION_FAILED" }),
      orderFixture({ id: "o-5", status: "CONFIRMED", total_price: null }),
    ];
    server.use(...orderHandlers({ pages: { 1: orderPage(items) } }).handlers);
    render(<OrderHistory />);
    const list = await screen.findByRole("list", { name: "Orders" });
    const rows = within(list).getAllByRole("listitem");
    expect(rows).toHaveLength(5);
    expect(rows[0]).toHaveTextContent("Music box");
    expect(rows[0]).toHaveTextContent("In production");
    expect(rows[0]).toHaveTextContent("248.60 USD");
    expect(rows[1]).toHaveTextContent("Completed");
    expect(rows[2]).toHaveTextContent("Cancelled");
    expect(rows[3]).toHaveTextContent("Reservation failed");
    expect(rows[4]).toHaveTextContent("Confirmed");
    expect(rows[4]).not.toHaveTextContent("USD");
    expect(within(list).getByRole("link", { name: "Music box" })).toHaveAttribute(
      "href",
      "/orders/o-1",
    );
  });

  it("paginates with Previous and Next, newest first as returned", async () => {
    const first = [orderFixture({ id: "new", product_name: "Newest" })];
    const second = [orderFixture({ id: "old", product_name: "Oldest" })];
    const { requests, handlers } = orderHandlers({
      pages: { 1: orderPage(first, 1, 1, 2), 2: orderPage(second, 2, 1, 2) },
    });
    server.use(...handlers);
    render(<OrderHistory pageSize={1} />);
    expect(await screen.findByText("Newest")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Oldest")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Previous" }));
    expect(await screen.findByText("Newest")).toBeInTheDocument();
    expect(requests).toEqual(["?page=1&page_size=1", "?page=2&page_size=1", "?page=1&page_size=1"]);
  });

  it("has an empty state", async () => {
    server.use(...orderHandlers({}).handlers);
    render(<OrderHistory />);
    expect(await screen.findByText("You have not confirmed any order yet.")).toBeInTheDocument();
  });

  it("has an error state with a retry", async () => {
    // No handler for /orders: the request fails with the generic server error below.
    const { http, HttpResponse } = await import("msw");
    const { API, errorBody } = await import("@/test/api-mock");
    let fail = true;
    server.use(
      http.get(`${API}/orders`, () =>
        fail
          ? HttpResponse.json(errorBody("INTERNAL_ERROR", "Unexpected error."), { status: 500 })
          : HttpResponse.json(orderPage([orderFixture()])),
      ),
    );
    render(<OrderHistory />);
    expect(await screen.findByText("Unexpected error.")).toBeInTheDocument();
    fail = false;
    await userEvent.setup().click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("list", { name: "Orders" })).toBeInTheDocument();
  });
});

describe("order detail", () => {
  it("shows status, confirmed date, price, delivery estimate and the quotation link", async () => {
    server.use(
      ...orderHandlers({ order: orderFixture(), quotationDisclaimer: "API disclaimer text." })
        .handlers,
    );
    render(<OrderDetail id={ORDER_ID} />);
    expect(await screen.findByRole("heading", { name: "Interior study" })).toBeInTheDocument();
    expect(screen.getAllByText("Confirmed").length).toBeGreaterThan(0);
    expect(screen.getByText(/November 27, 2026/)).toBeInTheDocument();
    expect(screen.getByText("Total price:").closest("p")).toHaveTextContent("248.60 USD");
    expect(screen.getByText("December 9, 2026")).toBeInTheDocument();
    expect(await screen.findByText("API disclaimer text.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View the quotation" })).toHaveAttribute(
      "href",
      `/quotations/${QUOTATION_ID}`,
    );
  });

  it("copes with a missing price and delivery date", async () => {
    server.use(
      ...orderHandlers({
        order: orderFixture({ total_price: null, estimated_delivery_date: null }),
      }).handlers,
    );
    render(<OrderDetail id={ORDER_ID} />);
    expect(await screen.findByText("The price is not available.")).toBeInTheDocument();
    expect(screen.getByText("Estimate unavailable")).toBeInTheDocument();
  });

  it("says not found for an unknown or foreign order without more detail", async () => {
    server.use(...orderHandlers({}).handlers);
    render(<OrderDetail id="not-mine" />);
    expect(await screen.findByText("Order not found")).toBeInTheDocument();
    expect(screen.getByText("This order does not exist or is not yours.")).toBeInTheDocument();
  });
});
