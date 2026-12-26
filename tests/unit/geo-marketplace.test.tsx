import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { hasPin, kilometres } from "@/app/marketplace/nearby";
import { LiveMarket } from "@/app/marketplace/live-market";

const item = {
  id: "1",
  stall_id: "1",
  name: "Peas",
  category: "vegetables",
  unit: "kg",
  quantity: 2,
  price_paise: 9000,
  photo: null,
  stall_name: "Produce",
  market: "Unit 1 & 2",
  city: "Bhubaneswar",
  state: "Odisha",
  description: "",
  hours: "",
  pickup: true,
  delivery: false,
};
it("scopes markets to the stall city, combines fulfilment filters and resets", async () => {
  const user = userEvent.setup();
  render(
    <LiveMarket
      items={[
        item,
        {
          ...item,
          id: "2",
          name: "Beans",
          city: " bhubaneswar ",
          market: "Old",
          delivery: true,
        },
        {
          ...item,
          id: "3",
          name: "Mint",
          city: "Cuttack",
          market: "Main",
          delivery: true,
        },
      ]}
    />,
  );
  const city = screen.getByLabelText("Stall city");
  const market = screen.getByLabelText("Local market");
  expect(within(city).getAllByRole("option")).toHaveLength(3);
  await user.selectOptions(city, "Bhubaneswar, Odisha");
  expect(within(market).queryByText("Main")).toBeNull();
  await user.selectOptions(market, "unit 1 & 2");
  expect(screen.getByRole("status")).toHaveTextContent("1 of 3");
  expect(screen.getByText(/Find market/).getAttribute("href")).toContain(
    "Unit%201%20%26%202%2C%20Bhubaneswar",
  );
  await user.selectOptions(screen.getByLabelText("How to get it"), "delivery");
  expect(screen.getByText("No items match.")).toBeVisible();
  await user.selectOptions(city, "Cuttack, Odisha");
  expect(market).toHaveValue("");
  expect(screen.getByText("Mint")).toBeVisible();
  await user.click(screen.getByText("Reset all"));
  expect(screen.getByRole("status")).toHaveTextContent("3 of 3");
});

it("requests location on demand, sorts and filters pinned stalls locally", async () => {
  const user = userEvent.setup();
  const getCurrentPosition = vi
    .fn()
    .mockImplementationOnce((_, fail) => fail())
    .mockImplementationOnce((success) =>
      success({ coords: { latitude: 20, longitude: 85 } }),
    );
  vi.stubGlobal(
    "navigator",
    Object.create(navigator, {
      geolocation: { value: { getCurrentPosition } },
    }),
  );
  try {
    render(
      <LiveMarket
        items={[
          item,
          { ...item, id: "2", name: "Mint", latitude: 20.05, longitude: 85 },
          { ...item, id: "3", name: "Beans", latitude: 20.01, longitude: 85 },
        ]}
      />,
    );
    expect(getCurrentPosition).not.toHaveBeenCalled();
    await user.click(screen.getByText("Use my location"));
    expect(screen.getByText(/Location unavailable/)).toBeVisible();
    await user.click(screen.getByText("Use my location"));
    expect(
      screen.getAllByRole("heading").map((node) => node.textContent),
    ).toEqual(["Beans", "Mint", "Peas"]);
    expect(screen.getByText("About 1.1 km away")).toBeVisible();
    await user.selectOptions(screen.getByLabelText("Distance"), "3");
    expect(screen.getByRole("status")).toHaveTextContent("1 of 3");
    await user.click(screen.getByText("Clear location"));
    expect(screen.getByRole("status")).toHaveTextContent("3 of 3");
    expect(screen.queryByText("About 1.1 km away")).toBeNull();
  } finally {
    vi.unstubAllGlobals();
  }
});
it("handles missing or invalid pins and short distances across longitude boundaries", () => {
  expect(hasPin({ latitude: null, longitude: 0 })).toBe(false);
  expect(hasPin({ latitude: 0, longitude: 181 })).toBe(false);
  expect(
    kilometres(
      { latitude: 0, longitude: 179.99 },
      { latitude: 0, longitude: -179.99 },
    ),
  ).toBeCloseTo(2.224, 2);
});
