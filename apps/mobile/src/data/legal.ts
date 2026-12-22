import { EARLY_MIN, HOLD_MIN } from "./booking";
import { CONTACT } from "./contact";

// The texts behind Terms and privacy. They follow the website's refund and privacy pages and what the server really does.
// DRAFT: a lawyer has to check them. Set CHECKED to true only after that; until then every page says it is a draft.
export const CHECKED = false;

export interface Doc {
  title: string;
  sub: string;
  sections: { h: string; p: string[] }[];
}

export const DOCS = {
  terms: {
    title: "Terms of use",
    sub: "Charging, booking, wallet and AutoPay",
    sections: [
      {
        h: "Who is who",
        p: [
          `This app is run by ${CONTACT.company} ("WayTara", "we").`,
          "The owner of a site sells you the charging and is named on your receipt. We provide the software, collect your payment for the owner and send back what you did not use.",
          "You must be at least 18 to use the app.",
        ],
      },
      {
        h: "Your account",
        p: ["You sign in with your mobile number. We need your name, your email and your vehicle before the first charge, for the bill and so that the owner knows which vehicle is charging.", "Keep your phone to yourself. Tell us at once if someone else uses your account."],
      },
      {
        h: "Charging and paying",
        p: [
          "The price per kWh is shown before you pay. GST is included in it.",
          "You pay first and are billed for the energy delivered. The rest goes back to you by itself.",
          "A charge ends when you stop it, when what you paid is used up, when a limit you set is reached, or when someone else's booking starts. The app tells you before you pay if a booking shortens your charge.",
        ],
      },
      {
        h: "Booking",
        p: [
          "Booking a charger is free.",
          `The charger is kept for ${HOLD_MIN} minutes after the booked time. If you have not started charging by then, the booking is cancelled and others can use the charger.`,
          `You can start up to ${EARLY_MIN} minutes early if the charger is free.`,
          "A booking is not a promise that the charger works. If it is out of order we tell you as soon as we know.",
        ],
      },
      {
        h: "Wallet",
        p: ["Money in the wallet pays for charging at WayTara chargers and for nothing else. It earns no interest and cannot be sent to another person.", "You can take it out at any time. It goes back to where you added it from. Money set aside for a charge that is running can be taken out after the charge."],
      },
      {
        h: "UPI AutoPay",
        p: [
          "AutoPay is your choice. You approve a limit once in your UPI app. ₹1 is taken for this and given back.",
          "Your wallet pays first. When it is empty you can go on charging up to the limit. Your bank pays what is due, usually the next day, and tells you before it does.",
          "If your bank does not pay, AutoPay stops until you have added the amount due to your wallet.",
          "You can switch AutoPay off at any time, in the app once nothing is due, or in your UPI app. An amount that is due still has to be paid.",
        ],
      },
      {
        h: "Family and friends",
        p: ["People you add charge with your wallet, your AutoPay and your free kWh, within the limits you set. You pay for what they charge. You can remove them at any time."],
      },
      {
        h: "At the charger",
        p: ["Use a cable and plug that fit your vehicle and are not damaged. Follow the signs at the site.", "Do not open, force or move a charger. Keep away from it if it smokes, sparks or is broken, and tell us.", "Move your vehicle when the charge is over, so that others can charge."],
      },
      {
        h: "If something goes wrong",
        p: ["Chargers can fail, and the power or the network can go. You never pay for energy you did not get.", "Nothing here takes away a right you have under consumer protection law, or limits responsibility that the law does not let us limit."],
      },
      {
        h: "Complaints",
        p: [
          `Tell us under Help, Report a problem, write to ${CONTACT.email} or call ${CONTACT.phone}.`,
          `If you are not happy with the answer, write to our Grievance Officer at ${CONTACT.grievance}, or by post to ${CONTACT.company}, ${CONTACT.address}. We confirm your complaint within 48 hours and settle it within one month.`,
        ],
      },
      {
        h: "Ending, changes and law",
        p: ["You can delete your account in Profile, or at charge.waytaraenergy.com/delete-account. Money in your wallet goes back to you first.", "We may block an account that is used to cheat or to damage chargers.", "If we change these terms in a way that matters to you, we tell you in the app before it applies.", "The laws of India apply. The courts at Chennai are responsible, without taking away your right to go to a consumer forum where you live."],
      },
    ],
  },
  refunds: {
    title: "Refunds",
    sub: "What comes back, where and when",
    sections: [
      {
        h: "What you did not use",
        p: ["When a charge ends, we bill the energy delivered and send the rest back. You do not have to ask.", "It goes to the same UPI account, card or bank account you paid from. We start it within a few minutes. Your bank usually shows it in 5 to 7 working days.", "Less than ₹1 cannot be sent back, because the payment company does not send so little. It is counted as used."],
      },
      { h: "If charging does not start", p: ["If the charge does not start within 10 minutes of your payment, the whole amount goes back."] },
      { h: "Stopping early", p: ["You can stop at any time and pay for the energy delivered until then. There is no fee for stopping, for not starting or for cancelling a booking."] },
      { h: "Wallet", p: ["Only the energy delivered is taken from your wallet. Money you take out goes back to where you added it from, usually in 5 to 7 working days."] },
      { h: "If an amount is wrong", p: [`Tell us within 30 days of the charge, under Help, Report a problem, or write to ${CONTACT.billing}. We check the charger's record and the payment, and reply within 7 working days. If we owe you money, we send it the way you paid.`, "If money left your account and the app shows the payment as failed, your bank normally returns it by itself. If it does not, tell us."] },
    ],
  },
  privacy: {
    title: "Privacy",
    sub: "What we keep, why, and who sees it",
    sections: [
      {
        h: "What we keep",
        p: [
          "Your mobile number, name and email, and your vehicles.",
          "Your charges, bookings, receipts, wallet and limits, and the people you add to your account.",
          "How you paid, such as the UPI app or the last digits of a card. Full card numbers and UPI PINs never reach us.",
          "What you write to us when you report a problem.",
          "A code for your phone that lets us send it notifications, if you allow them.",
        ],
      },
      { h: "Your location", p: ["If you allow it, your location is used while the app is open to show the chargers near you. We do not keep it, and the app works without it."] },
      { h: "Fingerprint and face lock", p: ["If you turn on the app lock, your phone checks your fingerprint or face itself. We never see or keep it."] },
      { h: "What we use it for", p: ["To sign you in, run your charge, take payments and send money back, write your bill, tell you when a charge starts and ends, and help you. We send no advertising unless you said we may."] },
      {
        h: "Who else sees it",
        p: [
          "The owner of a site where you charge or book sees your name, number, vehicle and what you charged there, because they sell you the energy.",
          "The companies that help us run the app, each only what it needs: payments (Cashfree), the sign-in code by SMS, notifications (Google Firebase on Android, Apple on iPhone, sent through Expo), maps, emails, and the servers that store the data.",
          "Authorities, where the law requires it. We do not sell your data.",
        ],
      },
      { h: "How long we keep it", p: ["As long as you have an account. When you delete it, your details are removed. Bills and payment records stay for as long as the tax rules ask."] },
      { h: "Your rights", p: ["You can ask what we keep about you, have it corrected or deleted, take back a permission, and name someone to act for you.", `Write to ${CONTACT.privacy}. If we do not settle it, write to our Grievance Officer at ${CONTACT.grievance}. You can also complain to the Data Protection Board of India.`] },
    ],
  },
} satisfies Record<string, Doc>;
export type DocKey = keyof typeof DOCS;
