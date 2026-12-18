// Quote-form templates per division. Used by the browser form and by server validation.
const f = (key, label, type = "text", extra = {}) => ({ key, label, type, ...extra });
export const FORM_FIELDS = {
  prints: [
    f("product", "What do you need printed?", "select", {
      required: true,
      options: [
        "Business cards",
        "Flyers",
        "Posters",
        "Banners",
        "Brochures",
        "Invitations and programmes",
        "Packaging",
        "Stationery",
        "Other",
      ],
    }),
    f("quantity", "Quantity", "text", { required: true, placeholder: "e.g. 500" }),
    f("size", "Size", "text", { placeholder: "e.g. A5, 90 x 55 mm" }),
    f("stock", "Paper / material and finish", "text", { placeholder: "e.g. 350gsm matte, laminated" }),
    f("sides", "Printed sides", "select", { options: ["Single-sided", "Double-sided", "Not sure"] }),
    f("notes", "Anything else we should know?", "textarea"),
  ],
  multimedia: [
    f("projectType", "Type of project", "select", {
      required: true,
      options: [
        "Photography",
        "Video production",
        "Business commercial",
        "Social media content",
        "Graphic design",
        "Other",
      ],
    }),
    f("eventDate", "Preferred date", "date"),
    f("location", "Location", "text"),
    f("scope", "Duration or scope", "text", { placeholder: "e.g. 1-minute video, 2-hour event" }),
    f("usage", "Where will it be used?", "text", { placeholder: "e.g. Instagram, TV, website" }),
    f("notes", "Brief and references", "textarea", { required: true }),
  ],
  apparel: [
    f("items", "What do you need?", "select", {
      required: true,
      options: [
        "Custom tailoring",
        "Corporate uniforms",
        "School uniforms",
        "Branded T-shirts",
        "Caps",
        "Bags",
        "Embroidery",
        "Other",
      ],
    }),
    f("quantity", "Quantity", "text", { required: true }),
    f("sizes", "Sizes", "select", { options: ["I have a size list", "I need measurements taken", "Not sure yet"] }),
    f("branding", "Branding", "select", { options: ["Logo ready", "Need logo or design help", "No branding"] }),
    f("colours", "Colours / fabric preferences", "text"),
    f("notes", "Anything else we should know?", "textarea"),
  ],
  aid: [
    f("type", "How would you like to engage?", "select", {
      required: true,
      options: ["Partnership", "Propose an initiative", "Volunteer", "Other"],
    }),
    f("notes", "Tell us more", "textarea", { required: true }),
  ],
  group: [
    f("department", "Which division is this for?", "select", {
      options: ["Zulhaco Prints", "Zulhaco Multimedia", "Zulhaco Apparel", "Zulhaco Aid", "Not sure"],
    }),
    f("notes", "Your message", "textarea", { required: true }),
  ],
};
export const ARTWORK_DIVISIONS = ["prints", "apparel", "multimedia"];
