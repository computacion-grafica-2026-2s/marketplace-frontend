import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "./ConfirmDialog";

function Harness({ onConfirm = vi.fn() }: { onConfirm?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Delete thing
      </button>
      <button type="button">Behind the dialog</button>
      <ConfirmDialog
        open={open}
        title="Delete thing"
        message="This cannot be undone."
        confirmLabel="Delete"
        cancelLabel="Keep it"
        onConfirm={onConfirm}
        onCancel={() => setOpen(false)}
      />
    </>
  );
}

describe("ConfirmDialog focus management", () => {
  it("moves focus into the dialog, keeps Tab inside and returns focus on Escape", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const trigger = screen.getByRole("button", { name: "Delete thing" });
    await user.click(trigger);

    const dialog = screen.getByRole("dialog", { name: "Delete thing" });
    const keep = screen.getByRole("button", { name: "Keep it" });
    const confirm = screen.getByRole("button", { name: "Delete" });
    expect(dialog).toBeInTheDocument();
    expect(keep).toHaveFocus();

    await user.tab();
    expect(confirm).toHaveFocus();
    await user.tab();
    expect(keep).toHaveFocus();
    await user.tab({ shift: true });
    expect(confirm).toHaveFocus();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});
