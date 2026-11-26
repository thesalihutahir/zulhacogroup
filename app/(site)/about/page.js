import site from "@/lib/site.json";
import { Section, Kicker } from "@/components/ui";

export const metadata = { title: "About", description: "About Zulhaco Group: our story, mission, values and the principles that guide our business." };
const values = [["Integrity", "Acting honestly, keeping commitments and keeping words and actions consistent."], ["Quality", "High standards in products, services, workmanship and customer experience."], ["Innovation", "Improving methods and adapting responsibly to changing needs."], ["Customer Satisfaction", "Listening to clients and delivering what we agreed."], ["Community Impact", "Doing business in a way that benefits people, institutions and communities."]];

export default function About() {
  const c = site.company;
  return (
    <>
      <Section className="!pb-6"><Kicker>About</Kicker><h1 className="mb-4">About Zulhaco Group</h1>
        <p className="max-w-2xl text-lg text-slate">Zulhaco Group is a Nigerian business group operating through {c.legal}, bringing together printing, multimedia, apparel and community-impact divisions.</p></Section>
      <Section className="!pt-6" id="story"><Kicker>Our story</Kicker><h2 className="mb-3">From idea to company.</h2>
        <p className="max-w-2xl text-slate">Zulhaco began in late 2023, when its founders started developing the business concept. It was incorporated as {c.legal} on {c.incorporated}, and is structured around four complementary divisions that share one standard of professional and ethical conduct.</p></Section>
      <Section><div className="grid gap-6 md:grid-cols-2">
        <div className="card"><Kicker>Mission</Kicker><p>To build and nurture a business that delivers top-notch products and services while contributing to the growth of other businesses and positively impacting society through adherence to Islamic principles.</p></div>
        <div className="card"><Kicker>Vision</Kicker><p>To become a leading conglomerate recognised for its ethical practices, quality services and positive societal impact.</p></div></div></Section>
      <Section><Kicker>Values</Kicker><h2 className="mb-6">What we stand for.</h2>
        <div className="grid gap-4 md:grid-cols-3">{values.map(([t, d]) => <div key={t} className="card"><h3 className="mb-1">{t}</h3><p className="text-slate">{d}</p></div>)}</div></Section>
      <Section><Kicker>Ethics at Heart</Kicker><h2 className="mb-3">Islamic business principles, in practice.</h2>
        <p className="max-w-2xl text-slate">We aim to be honest in what we represent, fair in our agreements, transparent in pricing, and faithful to our commitments, with customers, employees, suppliers, partners and beneficiaries alike. We avoid deceptive or exploitative practices.</p></Section>
      <Section id="leadership"><Kicker>Leadership</Kicker><h2 className="mb-6">Founders.</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="card"><h3>Abdulrahman Ibrahim Ibrahim</h3><p className="text-slate">Co-Founder and Chief Executive Officer</p></div>
          <div className="card"><h3>Salihu Tahir</h3><p className="text-slate">Co-Founder and Chief Financial Officer</p></div></div></Section>
      <Section id="company"><Kicker>Company information</Kicker>
        <table className="table max-w-2xl"><tbody>
          <tr><th>Registered name</th><td>{c.legal}</td></tr><tr><th>Registration</th><td>{c.rc} (Corporate Affairs Commission, Nigeria)</td></tr>
          <tr><th>Incorporated</th><td>{c.incorporated}</td></tr><tr><th>Legal form</th><td>Private company limited by shares</td></tr>
          <tr><th>Also registered with</th><td>SMEDAN</td></tr><tr><th>Registered address</th><td>{c.address}</td></tr></tbody></table></Section>
    </>
  );
}
