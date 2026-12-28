"use client";
import { Button } from "@/components/ui/core";
import { Facts } from "@/components/Facts";
import { Field, Select, TextInput } from "@/components/ui/forms";
import { Head } from "@/components/ui/rows";
import { BIZ, Part, Switches, Text, num } from "./parts";

const BANK = [
  ["bank", "Bank"],
  ["accountName", "Account name"],
  ["accountNumber", "Account number"],
];

/** Settings > Payments and invoices: how customers can pay online, and what an invoice shows. */
export default function PaymentSettings({ settings: s, divisions, allow }) {
  const locked = allow.biz ? "" : BIZ;
  const { methods, useSubaccounts, feeBearer, subaccounts } = s.payments;
  const way = (k, title, sub, off) => ({
    k,
    title,
    sub,
    off,
    on: !!methods[k],
    body: (on) => ({ payments: { methods: { [k]: on } } }),
  });
  const banks = s.bankDetails || [];
  return (
    <div className="max-w-2xl">
      <Head title="Ways to pay online" className="!mt-0" />
      <Switches
        label="Ways to pay online"
        locked={locked}
        rows={[
          way(
            "account",
            "Own account number",
            useSubaccounts
              ? "Off while each division has its own account"
              : "One for each customer. Paystack takes 1%, at most ₦300",
            useSubaccounts
          ),
          way(
            "transfer",
            "Bank transfer",
            methods.account && !useSubaccounts
              ? "Hidden on invoices: customers have their own number"
              : "A one-time account number"
          ),
          way("card", "Debit card"),
          way(
            "googlePay",
            "Google Pay",
            methods.card ? "Switch it on in Paystack first" : "Needs debit card on",
            !methods.card
          ),
          way("bank", "OPay and other banks", "Switch it on in Paystack first"),
          way("ussd", "USSD", "GTBank *737#"),
          {
            k: "donations",
            title: "Donations",
            sub: "Only after Paystack confirms",
            on: !!s.donationsEnabled,
            body: (on) => ({ donationsEnabled: on }),
          },
          {
            k: "divisions",
            title: "A bank account for each division",
            sub: "Needs a Paystack subaccount for each",
            on: !!useSubaccounts,
            body: (on) => ({ payments: { useSubaccounts: on } }),
          },
        ]}
      />
      {useSubaccounts && (
        <Part
          title="Division accounts"
          locked={locked}
          rows={[
            ...divisions.map((d) => [d.name, subaccounts[d.slug] || "Main account"]),
            ["Paystack fee paid by", feeBearer === "subaccount" ? "The division" : "The main account"],
          ]}
          start={() => ({ ...subaccounts, feeBearer })}
          body={({ feeBearer: who, ...codes }) => ({
            payments: {
              feeBearer: who,
              subaccounts: Object.fromEntries(Object.entries(codes).map(([k, v]) => [k, v.trim()])),
            },
          })}
        >
          {(f, set) => (
            <>
              {divisions.map((d) => (
                <Text key={d.slug} f={f} set={set} k={d.slug} label={d.name} placeholder="ACCT_xxxxxxxx" />
              ))}
              <Field label="Who pays the Paystack fee" hint="An empty code uses the main account.">
                {(p) => (
                  <Select
                    {...p}
                    value={f.feeBearer}
                    onChange={(v) => set("feeBearer", v)}
                    options={[
                      { value: "account", label: "The main account" },
                      { value: "subaccount", label: "The division" },
                    ]}
                  />
                )}
              </Field>
            </>
          )}
        </Part>
      )}
      <Part
        title="Bank accounts on invoices"
        locked={locked}
        view={
          banks.length ? (
            <Facts rows={banks.map((b) => [b.bank, [b.accountNumber, b.accountName].filter(Boolean).join(", ")])} />
          ) : (
            <p className="text-muted">None yet</p>
          )
        }
        start={() => ({ list: banks.length ? banks : [{ bank: "", accountName: "", accountNumber: "" }] })}
        body={(f) => ({ bankDetails: f.list.filter((b) => b.accountNumber.trim()) })}
      >
        {(f, set) => (
          <>
            {f.list.map((b, i) => (
              <fieldset key={i} className="space-y-2.5 border-b border-line/60 pb-4">
                <legend className="sr-only">Bank account {i + 1}</legend>
                {BANK.map(([k, label]) => (
                  <TextInput
                    key={k}
                    aria-label={label}
                    placeholder={label}
                    inputMode={k === "accountNumber" ? "numeric" : undefined}
                    value={b[k]}
                    onChange={(e) =>
                      set(
                        "list",
                        f.list.map((x, n) => (n === i ? { ...x, [k]: e.target.value } : x))
                      )
                    }
                  />
                ))}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    set(
                      "list",
                      f.list.filter((_, n) => n !== i)
                    )
                  }
                >
                  Remove
                </Button>
              </fieldset>
            ))}
            {f.list.length < 5 && (
              <Button
                variant="soft"
                size="sm"
                icon="plus"
                onClick={() => set("list", [...f.list, { bank: "", accountName: "", accountNumber: "" }])}
              >
                Add an account
              </Button>
            )}
          </>
        )}
      </Part>
      <Part
        title="VAT and deposit"
        locked={locked}
        rows={[
          ["VAT", s.vatRate ? `${s.vatRate}%` : "Not charged"],
          ["VAT number", s.vatNumber],
          ["Usual deposit", s.depositPercent ? `${s.depositPercent}%` : "None"],
        ]}
        start={() => ({
          vatRate: s.vatRate || "",
          vatNumber: s.vatNumber || "",
          depositPercent: s.depositPercent || "",
        })}
        body={(f) => ({
          vatRate: num(f.vatRate),
          vatNumber: f.vatNumber.trim(),
          depositPercent: num(f.depositPercent) || null,
        })}
      >
        {(f, set) => (
          <>
            <Text
              f={f}
              set={set}
              k="vatRate"
              label="VAT (%)"
              inputMode="decimal"
              hint="Ask your accountant first. Empty: not charged."
            />
            <Text f={f} set={set} k="vatNumber" label="VAT number" />
            <Text f={f} set={set} k="depositPercent" label="Usual deposit (%)" inputMode="decimal" />
          </>
        )}
      </Part>
    </div>
  );
}
