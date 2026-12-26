import { act, fireEvent, render, screen } from "@testing-library/react";
import { it, vi, expect, afterEach } from "vitest";
import { Tracking } from "@/app/orders/tracking";
import { locate, report } from "@/app/orders/track-actions";
vi.mock("@/app/orders/track-actions", () => ({
  locate: vi.fn(),
  report: vi.fn(),
}));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});
it("shares only on request, stops on switching deliveries and ignores late fixes", async () => {
  const getCurrentPosition = vi.fn();
  vi.stubGlobal("navigator", { geolocation: { getCurrentPosition } });
  vi.mocked(report).mockResolvedValue(true);
  render(
    <>
      <Tracking id="a" vendor />
      <Tracking id="b" vendor />
    </>,
  );
  expect(getCurrentPosition).not.toHaveBeenCalled();
  fireEvent.click(screen.getAllByText("Share live location")[0]!);
  const fix = { coords: { latitude: 20, longitude: 85, accuracy: 8 } };
  await act(async () => getCurrentPosition.mock.calls[0]![0](fix));
  expect(report).toHaveBeenCalledWith("a", 20, 85, 8);
  fireEvent.click(screen.getByText("Share live location"));
  expect(report).toHaveBeenLastCalledWith("a", null, null, null);
  fireEvent.click(screen.getByText("Stop sharing"));
  await act(async () => getCurrentPosition.mock.calls[1]![0](fix));
  expect(report).toHaveBeenCalledTimes(2);
});
it("expires the map even if the next poll hangs", async () => {
  vi.useFakeTimers();
  vi.mocked(locate)
    .mockResolvedValueOnce({
      latitude: 20,
      longitude: 85,
      accuracy: 9,
      updated_at: new Date(Date.now() - 59000).toISOString(),
    })
    .mockReturnValue(new Promise(() => {}));
  await act(async () => {
    render(<Tracking id="a" vendor={false} />);
  });
  expect(screen.getByRole("link").getAttribute("href")).toContain(
    "query=20,85",
  );
  await act(async () => vi.advanceTimersByTimeAsync(15000));
  expect(screen.queryByRole("link")).toBeNull();
  expect(locate).toHaveBeenCalledTimes(2);
});
