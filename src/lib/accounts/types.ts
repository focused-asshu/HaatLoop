export type User = { id: string; email: string };
export type Session = { accessToken: string; refreshToken: string };
export type ApplicationInput = {
  stallName: string;
  market: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
  pickup: boolean;
  delivery: boolean;
};
export type Application = ApplicationInput & {
  status: "pending" | "approved" | "rejected";
};
export type ReviewItem = Application & { owner: string; submittedAt: string };
export type AuthResult =
  | { session: Session }
  | { error: "credentials" | "rate" | "email-limit" | "confirmation" };
export interface AccountStore {
  isReviewer(session: Session): Promise<boolean>;
  reviews(session: Session): Promise<ReviewItem[]>;
  decide(
    session: Session,
    owner: string,
    decision: "approved" | "rejected",
  ): Promise<boolean>;
  signUp(email: string, password: string): Promise<AuthResult>;
  signIn(email: string, password: string): Promise<AuthResult>;
  user(session: Session): Promise<User | null>;
  refresh(session: Session): Promise<Session | null>;
  signOut(session: Session): Promise<void>;
  application(session: Session): Promise<Application | null>;
  apply(session: Session, input: ApplicationInput): Promise<void>;
}
