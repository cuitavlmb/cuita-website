// The website's starting content (used only until someone edits it in the Content Manager). ONE copy for the server route and the page.
import type { WebsiteContent } from "@/context/WebsiteContentContext";
import { SCHOOL, copyrightYear } from "@/config/school.config";

/** Animated "photo to be updated" picture for leaders until real photos are uploaded in the Content Manager. */
export const LEADER_PLACEHOLDER = "/images/leader-placeholder.svg";

export function defaultWebsiteContent(): WebsiteContent {
  return {
    branding: {
      schoolName: "CUITA School",
      schoolShortName: "CUITA School",
      tagline: "Education is Key to Progress",
      establishedYear: "To be updated",
      headerAddress: "Address to be updated",
      footerLocation: "Address to be updated",
    },
    hero: {
      title: "One Group, Many Milestones",
      stats: [
        { label: "Total Students", value: "To be updated" },
        { label: "Expert Faculty", value: "To be updated" },
        { label: "Established", value: "To be updated" },
      ],
    },
    assets: {
      logo: "/images/school-logo.png",
      photos: [
        "/images/hero-1.png",
        "/images/hero-2.png",
        "/images/hero-3.png",
      ],
    },
    heroCaptions: [
      "CUITA School",
      "Learning Beyond Boundaries",
      "Growing Together",
    ],
    aboutTitle: "About Our School",
    aboutText:
      "CUITA School is committed to providing quality education to every child. Our experienced teachers and nurturing environment help students build strong foundations, develop good character, and grow toward a bright future.",
    institutionsTitle: "Our Group of Institutions",
    institutionsSubtitle:
      "From a child's first step into school — CUITA School walks with every learner through every stage.",
    institutions: [
      { id: "pre-nursery", ageRange: "Ages 2–3", title: "Pre-Nursery", description: "A warm, playful environment for the youngest learners — nurturing curiosity and early social skills from day one." },
      { id: "primary", ageRange: "Class 1–5", title: "Primary School", description: "Strong foundational education in literacy, numeracy, EVS and art with activity-based learning for classes 1–5." },
      { id: "kindergarten", ageRange: "LKG & UKG", title: "Kindergarten", description: "Play-based learning for LKG and UKG that builds early literacy, numeracy, and social skills before Class 1." },
      { id: "navodaya", ageRange: "Class 5", title: "Navodaya Coaching", description: "Focused entrance-exam coaching for Class 5 students preparing for Jawahar Navodaya Vidyalaya selection." },
    ],
    leadershipTitle: "School Administration",
    leadershipSubtitle: "Guided by dedicated leaders committed to nurturing every child's potential.",
    leadership: [
      { id: "principal", name: "To be updated", title: "Principal", photo: LEADER_PLACEHOLDER, bio: "The Principal leads teaching and learning at CUITA School, making sure every child gets a caring, quality education." },
      { id: "correspondent", name: "To be updated", title: "Correspondent", photo: LEADER_PLACEHOLDER, bio: "The Correspondent looks after the running of CUITA School, keeping it a safe and happy place to learn." },
    ],
    whyChooseUsTitle: "Why Choose Us",
    whyChooseUsSubtitle: "Discover what makes CUITA School the perfect choice for your child's education",
    whyChooseUs: [
      { id: "academic", title: "Academic Excellence", description: "Comprehensive curriculum designed to challenge and inspire students at every level.", icon: "BookOpen" },
      { id: "faculty", title: "Expert Faculty", description: "Dedicated teachers with advanced degrees and passion for student success.", icon: "Users" },
      { id: "sports", title: "Sports & Athletics", description: "State-of-the-art facilities and professional coaching for various sports.", icon: "Trophy" },
      { id: "transport", title: "Transportation", description: "Safe and reliable bus facility covering nearby areas for student convenience.", icon: "Bus" },
    ],
    contactTitle: "Contact Us",
    contactSubtitle: "We'd love to hear from you. Visit us or reach out anytime!",
    contact: {
      address: "Address to be updated",
      phone: "9110258028",
      emails: ["cuita.vlmb@gmail.com"],
      hours: "Monday – Saturday\n8:00 AM – 6:00 PM",
      footerTagline: "Education is Key to Progress — CUITA School. Committed to quality education for every child.",
      copyright: `© ${copyrightYear()} ${SCHOOL.name}, ${SCHOOL.address}. All rights reserved.`,
    },
  };
}
