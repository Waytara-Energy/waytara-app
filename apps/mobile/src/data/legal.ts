import { EARLY_MIN, HOLD_MIN } from "./booking";
import { CONTACT } from "./contact";

// The texts behind Terms and privacy. They follow the website's refund and privacy pages and what the server really does.
// DRAFT: a lawyer has to check them. Set CHECKED to true only after that; until then every page says it is a draft.
export const CHECKED = false;
/** when the texts were last changed, shown on the public pages */
export const UPDATED = "22 December 2026";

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
          "If you own or manage chargers or an energy system, the Terms for charger and site owners apply as well.",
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
          `Tell us under Support in the app, write to ${CONTACT.email} or call ${CONTACT.phone}.`,
          `If you are not happy with the answer, write to our Grievance Officer, ${CONTACT.grievanceName}, at ${CONTACT.grievance}, or by post to ${CONTACT.company}, ${CONTACT.address}. We confirm your complaint within 48 hours and settle it within one month.`,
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
      { h: "If an amount is wrong", p: [`Tell us within 30 days of the charge, under Support in the app, or write to ${CONTACT.billing}. We check the charger's record and the payment, and reply within 7 working days. If we owe you money, we send it the way you paid.`, "If money left your account and the app shows the payment as failed, your bank normally returns it by itself. If it does not, tell us."] },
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
      { h: "Your rights", p: ["You can ask what we keep about you, have it corrected or deleted, take back a permission, and name someone to act for you.", `Write to ${CONTACT.privacy}. If we do not settle it, write to our Grievance Officer, ${CONTACT.grievanceName}, at ${CONTACT.grievance}. You can also complain to the Data Protection Board of India.`] },
    ],
  },
  owners: {
    title: "Terms for charger and site owners",
    sub: "Managing chargers, energy systems and payouts",
    sections: [
      {
        h: "Who these are for",
        p: [
          "For owners of sites, chargers and energy systems (solar, battery, inverter) who list them with WayTara or manage them in the WayTara app or website, and for the people in their team.",
          "If you have signed a separate agreement with us, that agreement comes first where it says something different.",
        ],
      },
      {
        h: "What WayTara does",
        p: [
          "We show your chargers to drivers, let them pay, book and charge, collect their payments for you through our payment company, and pay you what is due.",
          "We give you and your team a place to see and control your chargers and, if you have one, your energy system: live readings, history, settings, prices, bookings, access lists and reports.",
        ],
      },
      {
        h: "Your account and your team",
        p: [
          "You decide who in your team gets access and what each person may do. You are responsible for what they do with it.",
          "Remove access when someone leaves. Tell us at once if you think someone else is using an account of your team.",
        ],
      },
      {
        h: "Prices, GST and invoices",
        p: [
          "You set the price per kWh and any free allowance or offer. The price drivers see includes GST.",
          "You sell the energy and are named on the driver's receipt. You are responsible for the GST on it and for any electricity rules that apply to your site. We invoice you our fee with GST.",
        ],
      },
      {
        h: "Payouts and fees",
        p: [
          "We keep our fee, as agreed with you, and the payment company's charges, and pay the rest to your bank account on the agreed schedule.",
          "Money a driver gets back, for energy not delivered or a charge that did not start, is not paid out to you. A refund or chargeback for a charge that was already paid out is taken from your next payout.",
          "Each payout comes with a statement of the charges, fees and refunds in it.",
        ],
      },
      {
        h: "Your chargers and your site",
        p: [
          "Chargers and wiring must be installed by a qualified electrician, meet the rules that apply, and be kept safe and in working order.",
          "Keep the charger connected to the internet, so that charges can be started, measured and stopped. Mark a charger as out of order in the app when it does not work.",
          "Drivers' safety at your site is your responsibility. Put up clear signs, and keep the parking bay free for charging.",
        ],
      },
      {
        h: "Control from the app",
        p: [
          "You and your team can start and stop charges, set limits, change settings and turn features such as eco mode on and off. Use them with care: you are responsible for the settings you choose.",
          "We may stop a charge, or take a charger off the app, for safety, when a payment is used up, or when a charger reports a fault.",
        ],
      },
      {
        h: "Energy systems",
        p: [
          "Readings come from your devices and our gateway. They can be late, missing or wrong, and are not a meter for billing with your power company.",
          "Changing inverter or battery settings from the app is done within the maker's limits and at your own risk. Check the maker's guidance before you change them.",
        ],
      },
      {
        h: "Drivers' data",
        p: [
          "You see the name, number, vehicle and charges of drivers who charge or book at your site. Use them only to run the charging and to help those drivers.",
          "Do not use them for advertising unless the driver agreed to it, and do not share them with others. Follow India's data protection law, as we do.",
        ],
      },
      {
        h: "Availability and responsibility",
        p: [
          "We work to keep the service running, but cannot promise it never stops. We tell you about planned work in advance where we can.",
          "Neither side is responsible for losses it could not foresee. Our responsibility for anything else is limited to the fees you paid us in the 3 months before it happened, except where the law does not allow such a limit.",
        ],
      },
      {
        h: "Ending and suspension",
        p: [
          "Either side can end this with 30 days' notice in writing. We pay what is due after refunds, and you can download your reports before the end.",
          "We may suspend a charger or an account at once for safety, fraud, misuse or an amount that is not paid, and tell you why.",
        ],
      },
      {
        h: "Changes, complaints and law",
        p: [
          "If we change these terms in a way that matters to you, we tell you at least 30 days before it applies.",
          `Write to ${CONTACT.partners}, or for a complaint to our Grievance Officer, ${CONTACT.grievanceName}, at ${CONTACT.grievance}.`,
          "The laws of India apply. The courts at Chennai are responsible.",
        ],
      },
    ],
  },
} satisfies Record<string, Doc>;
export type DocKey = keyof typeof DOCS;
