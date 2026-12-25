import { OrderBoard, type Props } from "../../orders/board";
export const metadata = {
  title: "Stall orders",
  robots: { index: false, follow: false },
};
export default async function Page({ searchParams }: Props) {
  return <OrderBoard vendor query={await searchParams} />;
}
