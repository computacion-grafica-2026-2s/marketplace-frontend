import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { InventoryAdjustForm, MaterialPricesPanel } from "@/components/admin/MaterialsAdmin";
import type { MaterialAdminResponse, PriceResponse } from "@/lib/api/types";
import { setAccessToken } from "@/lib/api/token-store";
import { API, errorBody } from "@/test/api-mock";

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => {
  server.resetHandlers();
  setAccessToken(null);
});
afterAll(() => server.close());

const SAMPLE_MATERIAL: MaterialAdminResponse = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  code: "WOOD_TABLE",
  name: "Table wood",
  description: null,
  unit: "kg",
  on_hand_quantity: "25.0000",
  reserved_quantity: "5.0000",
  available_quantity: "20.0000",
  procurement_lead_time_days: "3",
  is_active: true,
  current_price: {
    unit_price: "2.50",
    currency: "USD",
    effective_from: "2026-01-01T00:00:00Z",
  },
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

describe("MaterialPricesPanel (append-only price form)", () => {
  it("shows existing history without edit controls and appends a new price as a string", async () => {
    setAccessToken("admin-tok");
    const history: PriceResponse[] = [
      {
        id: "p1",
        material_id: SAMPLE_MATERIAL.id,
        unit_price: "2.50",
        currency: "USD",
        effective_from: "2026-01-01T00:00:00Z",
        created_at: "2026-01-01T00:00:00Z",
        created_by: "admin-1",
        note: null,
      },
    ];
    let postedBody: unknown = null;

    server.use(
      http.get(`${API}/admin/materials/${SAMPLE_MATERIAL.id}/prices`, () =>
        HttpResponse.json({ items: history, page: 1, page_size: 10, total: history.length }),
      ),
      http.post(`${API}/admin/prices`, async ({ request }) => {
        postedBody = await request.json();
        const created: PriceResponse = {
          id: "p2",
          material_id: SAMPLE_MATERIAL.id,
          unit_price: "4.75",
          currency: "USD",
          effective_from: "2026-12-01T00:00:00Z",
          created_at: "2026-11-26T00:00:00Z",
          created_by: "admin-1",
          note: null,
        };
        history.unshift(created);
        return HttpResponse.json(created, { status: 201 });
      }),
    );

    const onChanged = vi.fn();
    const user = userEvent.setup();
    render(<MaterialPricesPanel material={SAMPLE_MATERIAL} onChanged={onChanged} />);

    await waitFor(() => expect(screen.getByText(/\$2\.50|USD 2\.50|2\.50/)).toBeInTheDocument());
    expect(screen.queryByRole("button", { name: /Edit/i })).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/New unit price/i), "4.75");
    await user.click(screen.getByRole("button", { name: "Add new price" }));

    await waitFor(() => expect(screen.getByText("Price recorded")).toBeInTheDocument());
    expect(postedBody).toEqual({
      material_id: SAMPLE_MATERIAL.id,
      unit_price: "4.75",
      currency: "USD",
    });
    expect(onChanged).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByText(/4\.75/)).toBeInTheDocument());
  });
});

describe("InventoryAdjustForm (inventory floor error)", () => {
  it("displays the reserved floor and renders the server 409 error when below reserved", async () => {
    setAccessToken("admin-tok");
    server.use(
      http.patch(`${API}/admin/inventory/${SAMPLE_MATERIAL.id}`, () =>
        HttpResponse.json(
          {
            error: {
              ...errorBody(
                "INVENTORY_BELOW_RESERVED",
                "On-hand quantity cannot be lower than reserved quantity.",
                "corr-inv-1",
              ).error,
              details: [
                {
                  field: "body.on_hand_quantity",
                  issue: "Must be at least reserved_quantity (5.0000).",
                },
              ],
            },
          },
          { status: 409 },
        ),
      ),
    );

    const user = userEvent.setup();
    render(<InventoryAdjustForm material={SAMPLE_MATERIAL} onAdjusted={vi.fn()} />);

    expect(screen.getByText(/Reserved floor:/)).toBeInTheDocument();
    expect(screen.getByText("5.0000")).toBeInTheDocument();

    const qtyInput = screen.getByLabelText(/New on-hand quantity/i);
    await user.clear(qtyInput);
    await user.type(qtyInput, "3");
    await user.type(screen.getByLabelText(/Reason/i), "Cycle count");
    await user.click(screen.getByRole("button", { name: "Save inventory" }));

    await waitFor(() =>
      expect(
        screen.getAllByText(/Must be at least reserved_quantity \(5\.0000\)\./).length,
      ).toBeGreaterThanOrEqual(1),
    );
    expect(
      screen.getByText("On-hand quantity cannot be lower than reserved quantity."),
    ).toBeInTheDocument();
  });
});
