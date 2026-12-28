// Which banks could an account number belong to? Pure: no network. A number does not say its bank, but its last digit is
// a check worked out from the bank's code (the CBN's NUBAN standard, revised 2020), which rules most banks out.
const WEIGHTS = [3, 7, 3, 3, 7, 3, 3, 7, 3, 3, 7, 3, 3, 7, 3];

/** Does the check digit fit this bank? Banks have 3-digit codes; other institutions 5, written with a 9 in front. */
export function fitsBank(accountNumber, code) {
  if (!/^\d{10}$/.test(accountNumber) || !/^(\d{3}|\d{5})$/.test(code)) return false;
  const all = (code.length === 3 ? `000${code}` : `9${code}`) + accountNumber.slice(0, 9);
  const sum = WEIGHTS.reduce((s, w, i) => s + w * Number(all[i]), 0);
  return (10 - (sum % 10)) % 10 === Number(accountNumber[9]);
}

// These use the customer's phone number, without its first 0, as the account number.
const BY_PHONE = ["999992", "999991"]; // OPay, PalmPay
const isPhone = (n) => /^(70|71|80|81|90|91)\d{8}$/.test(n);
// The banks people use most, in the order to suggest them. Small ones are left to the list.
const COMMON =
  "50515 50211 058 044 057 011 033 214 070 232 221 301 035 032 050 076 082 215 302 303 101 105 063 068 100039".split(
    " "
  );

/** Likely banks for this number, best first: { code, name }. `saved`: accounts we already know. */
export function guessBanks(accountNumber, banks = [], saved = [], most = 4) {
  if (!/^\d{10}$/.test(accountNumber || "")) return [];
  const codes = [
    ...saved.filter((p) => p.accountNumber === accountNumber).map((p) => p.bankCode),
    ...(isPhone(accountNumber) ? BY_PHONE : []),
    ...COMMON.filter((c) => fitsBank(accountNumber, c)),
  ];
  return [...new Set(codes)]
    .map((c) => banks.find((b) => b.code === c))
    .filter(Boolean)
    .slice(0, most);
}
