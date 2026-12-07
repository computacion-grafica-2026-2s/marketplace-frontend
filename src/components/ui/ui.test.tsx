import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Alert } from "./Alert";
import { Button } from "./Button";
import { Card } from "./Card";
import { Input } from "./Input";
import { Spinner } from "./Spinner";
import { StatusBadge } from "@/components/quotations/StatusBadge";
import type { QuotationStatusValue } from "@/lib/api/types";

describe("ui components", () => {
  it("Input ties label, hint and error to the control", () => {
    render(<Input label="Email" hint="Work email" error="Required" />);
    const input = screen.getByLabelText("Email");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Work email Required");
  });

  it("Button is keyboard operable and disabled while loading", async () => {
    const onClick = vi.fn();
    const { rerender } = render(<Button onClick={onClick}>Save</Button>);
    const user = userEvent.setup();
    await user.tab();
    expect(screen.getByRole("button", { name: "Save" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onClick).toHaveBeenCalledTimes(1);
    rerender(
      <Button onClick={onClick} loading>
        Save
      </Button>,
    );
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("Alert uses role alert for errors and status otherwise", () => {
    render(
      <>
        <Alert variant="error">bad</Alert>
        <Alert variant="info">fyi</Alert>
      </>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("bad");
    expect(screen.getByRole("status")).toHaveTextContent("fyi");
  });

  it("Card renders its title as a heading and Spinner exposes a label", () => {
    render(
      <Card title="Title">
        <Spinner label="Working" />
      </Card>,
    );
    expect(screen.getByRole("heading", { name: "Title" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Working");
  });
});

describe("StatusBadge", () => {
  it("falls back to a neutral badge for a status this UI does not know", () => {
    render(<StatusBadge status={"SOMETHING_NEW" as QuotationStatusValue} />);
    const badge = screen.getByText(/Estado no disponible/);
    expect(badge).toHaveClass("badge-neutral");
  });
});
