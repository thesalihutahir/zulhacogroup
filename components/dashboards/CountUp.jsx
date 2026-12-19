const fmt = {
  number: (n) => Math.round(n).toLocaleString("en-NG"),
  naira: (n) => "₦" + Math.round(n).toLocaleString("en-NG"),
};
/** Formatted figure. (It used to count up on scroll; app screens now show the value straight away.) */
export default function CountUp({ value, format = "number" }) {
  return <span className="tabular-nums">{(fmt[format] || fmt.number)(value)}</span>;
}
