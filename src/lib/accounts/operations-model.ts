export type OrderEvent = {
  id: string;
  order_id: string;
  recipient_id: string;
  message: string;
  created_at: string;
  read_at: string | null;
};
export type Dispute = {
  id: string;
  order_id: string;
  opened_by: string;
  reason: string;
  status: "open" | "resolved" | "dismissed";
  resolution: string | null;
  created_at: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
};
export type Metrics = {
  pending: number;
  active: number;
  completed: number;
  expired: number;
  open_disputes: number;
};
