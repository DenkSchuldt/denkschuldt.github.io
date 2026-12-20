export interface CertificateRecord {
  url: string;
  image: string;
  imageWidth: number;
  imageHeight: number;
  title: string;
  date: string;
  slug: string;
}

type CertificateSource = Omit<CertificateRecord, "slug">;

const slugifyCertificate = (title: string) =>
  title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const CERTIFICATE_SOURCES: readonly CertificateSource[] = [
  {
    url: "https://online.hbs.edu/verify-certificate?dvid=PTKC6R24",
    image: "business-analytics.jpeg",
    imageWidth: 983,
    imageHeight: 1280,
    title: "Business Analytics",
    date: "November 2025",
  },
  {
    url: "https://www.interaction-design.org/members/denny-k-schuldt/certificate/course/aab8be7b-092b-4381-9ad4-c6c6388b1196?r=denny-k-schuldt",
    image: "course-certificate-ux-management-strategy-and-tactics.jpg",
    imageWidth: 1920,
    imageHeight: 1408,
    title: "UX Management: Strategy and Tactics",
    date: "October 2025",
  },
  {
    url: "https://www.interaction-design.org/members/denny-k-schuldt/certificate/masterclass/mcc_39bb830818de407cb288495443738fcc?r=denny-k-schuldt",
    image:
      "masterclass-certificate-how-to-design-engaging-products-insights-from-fortnite-ux-strategy.jpg",
    imageWidth: 1921,
    imageHeight: 1408,
    title: "How to Design Engaging Products: Insights from Fortnite's UX",
    date: "August 2025",
  },
  {
    url: "https://www.interaction-design.org/members/denny-k-schuldt/certificate/masterclass/mcc_9e87d165ea6d4e53b3c42bf85e185671?r=denny-k-schuldt",
    image: "masterclass-certificate-design-patterns-for-ai-ux.jpg",
    imageWidth: 1921,
    imageHeight: 1408,
    title: "How to Elevate the User Experience of AI with Design Patterns",
    date: "August 2025",
  },
  {
    url: "https://www.interaction-design.org/members/denny-k-schuldt/certificate/course/bdcc9ca0-c9fd-43e1-bdf4-35a162d73deb?certificateType=course&r=denny-k-schuldt",
    image: "course-certificate-hci-thought-and-emotion.jpg",
    imageWidth: 1920,
    imageHeight: 1408,
    title: "Design for Thought and Emotion",
    date: "May 2025",
  },
  {
    url: "https://www.interaction-design.org/members/denny-k-schuldt/certificate/course/674a675b-00e1-4554-8286-66a9acd802ac?certificateType=course&r=denny-k-schuldt",
    image: "course-certificate-design-for-a-better-world-with-don-norman-course.jpg",
    imageWidth: 1920,
    imageHeight: 1408,
    title: "Design for a Better World with Don Norman",
    date: "May 2025",
  },
  {
    url: "https://www.interaction-design.org/members/denny-k-schuldt/certificate/masterclass/mcc_b7228b61c46b4920a174be130ce321f9?r=denny-k-schuldt",
    image:
      "masterclass-certificate-learning-experience-design-that-delivers-impact-a-step-by-step-guide.jpg",
    imageWidth: 1921,
    imageHeight: 1408,
    title: "Learning Experience Design That Delivers Impact: A Step-by-Step Guide",
    date: "May 2025",
  },
  {
    url: "https://www.interaction-design.org/members/denny-k-schuldt/certificate/course/cd130101-b4a3-4a80-a4a3-54a992d4fbd5?r=denny-k-schuldt",
    image: "course-certificate-ai-for-designers.jpg",
    imageWidth: 818,
    imageHeight: 600,
    title: "AI for Designers",
    date: "April 2024",
  },
  {
    url: "https://www.interaction-design.org/members/denny-k-schuldt/certificate/masterclass/mcc_22661bf7b1aa41b599672ea7eb8453b9?r=denny-k-schuldt",
    image: "masterclass-certificate-the-importance-of-emotional-intelligence-in-ux.jpg",
    imageWidth: 819,
    imageHeight: 600,
    title: "The Importance of Emotional Intelligence in UX",
    date: "March 2024",
  },
  {
    url: "https://www.interaction-design.org/members/denny-k-schuldt/certificate/course/cd917770-e411-41d1-bb96-c910b9feb3ab?r=denny-k-schuldt",
    image: "course-certificate-hci-perception-and-memory.jpg",
    imageWidth: 818,
    imageHeight: 600,
    title: "Perception and Memory in HCI and UX",
    date: "March 2024",
  },
  {
    url: "https://www.credential.net/05270819-3832-4321-883e-b401c38de4a5#gs.6bjgtw?r=denny-k-schuldt",
    image: "certificate-pm-colectivo23.54bf54a8.png",
    imageWidth: 776,
    imageHeight: 600,
    title: "Product Management",
    date: "January 2024",
  },
  {
    url: "https://www.interaction-design.org/members/denny-k-schuldt/certificate/course/309f9f8f-5977-4f10-a3c9-405ca32af763?r=denny-k-schuldt",
    image: "course-certificate-journey-mapping.jpg",
    imageWidth: 818,
    imageHeight: 600,
    title: "Journey Mapping",
    date: "December 2023",
  },
  {
    url: "https://www.interaction-design.org/members/denny-k-schuldt/certificate/course/1dc1d6bb-f2f3-453f-a50b-6207feb12c82?r=denny-k-schuldt",
    image: "course-certificate-accessibility-how-to-design-for-all.jpg",
    imageWidth: 818,
    imageHeight: 600,
    title: "Accessibility: How to Design for All",
    date: "October 2021",
  },
  {
    url: "https://www.interaction-design.org/members/denny-k-schuldt/certificate/course/53376127-fcaa-4ae4-8b76-6e5073a48b67?r=denny-k-schuldt",
    image: "course-certificate-information-visualization-getting-dashboards-right.jpg",
    imageWidth: 818,
    imageHeight: 600,
    title: "Information Visualization: Getting Dashboards Right",
    date: "October 2021",
  },
  {
    url: "https://www.interaction-design.org/members/denny-k-schuldt/certificate/course/4d50e6f2-10d5-4212-8f3b-371475323472?r=denny-k-schuldt",
    image: "course-certificate-data-driven-design-quantitative-research-for-ux.jpg",
    imageWidth: 818,
    imageHeight: 600,
    title: "Data-Driven Design: Quantitative Research for UX",
    date: "September 2021",
  },
];

export const CERTIFICATES: readonly CertificateRecord[] = CERTIFICATE_SOURCES.map((record) => ({
  ...record,
  slug: slugifyCertificate(record.title),
}));

export const certificateImagePath = (certificate: CertificateRecord) =>
  `/certificates/${certificate.image}`;

export const certificateThumbnailPath = (certificate: CertificateRecord) =>
  `/certificates/thumbs/${certificate.image.replace(/\.[^.]+$/, ".jpg")}`;

export function certificateIssuer(certificate: CertificateRecord): string | null {
  if (certificate.url.includes("interaction-design.org")) return "Interaction Design Foundation";
  if (certificate.url.includes("online.hbs.edu")) return "Harvard Business School Online";
  return null;
}
