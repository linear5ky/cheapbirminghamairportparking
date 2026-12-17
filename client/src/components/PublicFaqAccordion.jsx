import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger
} from "./ui/accordion.jsx";

export const FAQ_SUPPORT_EMAIL = "info@cheapbirminghamairportparking.co.uk";

function FaqEmailLink() {
  return (
    <a href={`mailto:${FAQ_SUPPORT_EMAIL}`} className="font-medium text-[var(--ref-primary)] underline">
      {FAQ_SUPPORT_EMAIL}
    </a>
  );
}

const FAQ_ITEMS = [
  {
    id: "who",
    question: "Who are we?",
    answer: (
      <p>
        We are a booking agent who aims to provide the best deals for airport and port parking. We work with trusted
        service providers.
      </p>
    )
  },
  {
    id: "book",
    question: "How do I book?",
    answer: (
      <p>
        Enter the dates and times for your drop-off and return, then press Find parking. This brings up deals from the
        service providers which have availability. Once you are happy with a deal, press Select and follow the payment
        instructions.
      </p>
    )
  },
  {
    id: "amend",
    question: "How do I amend an existing booking?",
    answer: (
      <p>
        For amendments to existing bookings please email <FaqEmailLink />
      </p>
    )
  },
  {
    id: "cancel",
    question: "Can I cancel my booking? And will I receive a refund?",
    answer: (
      <p>We require a 72 hour notice for refunds. All refunds and cancellations are subject to an Administration Fee.</p>
    )
  },
  {
    id: "address",
    question: "How do I find the car park address for my booking?",
    answer: (
      <p>
        An email confirmation will be sent to your email address with all the booking details including departure and
        return instructions. Please check your inbox and junk mail. If you have not received an email confirmation,
        please email <FaqEmailLink />
      </p>
    )
  },
  {
    id: "disabled",
    question: "What facilities are there for disabled passengers?",
    answer: (
      <p>
        Some services may not be suitable for disabled customers, such as Park and Walk. Most of our service providers
        accommodate disabled customers via services such as Park and Ride and Meet and Greet. If you have any special
        requirements, please email <FaqEmailLink />
      </p>
    )
  },
  {
    id: "restrictions",
    question: "Are there any height or length restrictions on vehicles?",
    answer: (
      <p>
        Yes, most service providers only allow vehicles 1.9m high and 5m long or under. Most standard cars meet these
        specifications. Please remove roof boxes which exceed the height limit. No trailers are accepted. If you have
        any enquiries not covered in the FAQ please contact our helpful team on <FaqEmailLink />
      </p>
    )
  }
];

export function PublicFaqAccordion() {
  return (
    <Accordion type="single" collapsible className="w-full">
      {FAQ_ITEMS.map((item) => (
        <AccordionItem key={item.id} value={item.id} className="border-slate-200 last:border-b-0">
          <AccordionTrigger className="cursor-pointer py-4 text-base font-semibold text-[var(--ref-navy)] hover:no-underline">
            {item.question}
          </AccordionTrigger>
          <AccordionContent className="leading-relaxed text-slate-600">{item.answer}</AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}

export function PublicFaqContactLine({ className = "mt-4 text-sm leading-relaxed text-slate-600" }) {
  return (
    <p className={className}>
      If you have any enquiries not covered in the FAQ please contact our helpful team on <FaqEmailLink />
    </p>
  );
}
