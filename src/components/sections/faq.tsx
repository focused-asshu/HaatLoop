export const faqs = [
  [
    "What is HaatLoop?",
    "HaatLoop is an early-stage idea for connecting small vegetable vendors with nearby buyers of suitable unsold produce in India. Buyers could reserve for pickup or choose home delivery.",
  ],
  [
    "Is it available for real orders?",
    "Only published products from open stalls accept orders. When there is no live inventory, the marketplace shows examples labeled Demo.",
  ],
  [
    "Who could list produce?",
    "The intended users are small vegetable vendors with suitable edible produce left to offer. Where applications are open, sign in to My account to submit your stall for review. Applying does not publish a listing.",
  ],
  [
    "How would pickup work?",
    "Request a time and check My orders for confirmation. Unconfirmed requests expire after 30 minutes. You can cancel until pickup is ready or delivery is dispatched.",
  ],
  [
    "How would payment work?",
    "Pay at pickup or delivery. HaatLoop does not process online payments.",
  ],
  [
    "Would there be delivery?",
    "Where offered, enter your address and request a delivery time. The stall must confirm your request. Check My orders for dispatch updates.",
  ],
  [
    "How would quality be handled?",
    "The intended principles are edible produce, honest condition descriptions and vendor accountability. Verification, reporting and enforcement are not yet operational; no quality guarantee is being offered.",
  ],
] as const;

export function FAQ() {
  return (
    <section
      id="faq"
      className="section faq-grid container"
      aria-labelledby="faq-heading"
    >
      <div>
        <p className="eyebrow">06 / A few good questions</p>
        <h2 id="faq-heading">
          Glad you
          <br />
          <em>asked.</em>
        </h2>
        <p>
          Here’s what we know.
          <br />
          And what’s still taking shape.
        </p>
      </div>
      <div className="faq-list">
        {faqs.map(([question, answer]) => (
          <details key={question}>
            <summary>
              {question}
              <span aria-hidden="true">+</span>
            </summary>
            <p>{answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
