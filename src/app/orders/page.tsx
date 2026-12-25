import { OrderBoard, type Props } from "./board";
export const metadata = {
  title: "My orders",
  robots: { index: false, follow: false },
};
export default async function Page({ searchParams }: Props) {
  return <OrderBoard vendor={false} query={await searchParams} />;
}
