import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { StallPin } from "@/app/vendor/stall-pin";
import { updatePin } from "@/app/vendor/stall-location";

vi.mock("@/app/vendor/stall-location", () => ({
  updatePin: vi.fn().mockResolvedValue(true),
}));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
it("previews coordinates privately before explicit publish and supports removal", async () => {
  const user = userEvent.setup();
  const getCurrentPosition = vi.fn((ok) =>
    ok({ coords: { latitude: 20.123456, longitude: 85.3, accuracy: 12 } }),
  );
  vi.stubGlobal("navigator", { geolocation: { getCurrentPosition } });
  const { rerender } = render(<StallPin pin={null} />);
  await user.click(screen.getByText(/Public stall pin/));
  expect(getCurrentPosition).not.toHaveBeenCalled();
  await user.click(screen.getByText("Preview my location"));
  expect(updatePin).not.toHaveBeenCalled();
  await user.click(screen.getByText("Publish public pin"));
  const pin = { latitude: 20.12346, longitude: 85.3 };
  expect(updatePin).toHaveBeenCalledWith(pin);
  rerender(<StallPin pin={pin} />);
  await user.click(screen.getByText("Remove public pin"));
  expect(updatePin).toHaveBeenLastCalledWith(null);
});
