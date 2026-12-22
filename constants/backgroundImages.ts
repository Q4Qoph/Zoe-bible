export interface BackgroundImageItem {
  id: string;
  title: string;
  subtitle: string;
  source: any;
  overlayGradient: [string, string];
  accentColor: string;
}

export const HERO_BACKGROUNDS: BackgroundImageItem[] = [
  {
    id: "amber-mountains",
    title: "Golden Rays",
    subtitle: "Amber mountain sunrise",
    source: require("../assets/images/backgrounds/hero-amber-mountains.jpg"),
    overlayGradient: ["rgba(20, 10, 5, 0.15)", "rgba(12, 6, 2, 0.82)"],
    accentColor: "#FFB088",
  },
  {
    id: "sunset-burst",
    title: "Dawn Horizon",
    subtitle: "Morning sunburst",
    source: require("../assets/images/backgrounds/hero-sunset-burst.jpg"),
    overlayGradient: ["rgba(10, 15, 25, 0.12)", "rgba(5, 8, 18, 0.82)"],
    accentColor: "#FFA07A",
  },
  {
    id: "alpine-glow",
    title: "Alpine Summit",
    subtitle: "Golden hour peaks",
    source: require("../assets/images/backgrounds/hero-alpine-glow.jpg"),
    overlayGradient: ["rgba(15, 12, 20, 0.14)", "rgba(10, 8, 16, 0.82)"],
    accentColor: "#FDE68A",
  },
  {
    id: "still-waters",
    title: "Still Waters",
    subtitle: "Peaceful mountain lake",
    source: require("../assets/images/backgrounds/hero-still-waters.jpg"),
    overlayGradient: ["rgba(12, 18, 30, 0.12)", "rgba(8, 12, 24, 0.82)"],
    accentColor: "#BAE6FD",
  },
  {
    id: "misty-forest",
    title: "Misty Forest",
    subtitle: "Deep evergreen pines",
    source: require("../assets/images/backgrounds/hero-misty-forest.jpg"),
    overlayGradient: ["rgba(5, 18, 12, 0.18)", "rgba(2, 12, 8, 0.84)"],
    accentColor: "#6EE7B7",
  },
];

export const BANNER_IMAGES = {
  readingPlan: require("../assets/images/backgrounds/banner-reading-plan.jpg"),
  sermon: require("../assets/images/backgrounds/banner-sermon.jpg"),
};

/**
 * Returns a daily rotating hero background so users experience fresh imagery every day.
 */
export function getDailyHeroBackground(): BackgroundImageItem {
  const today = new Date();
  const dayOfYear = Math.floor(
    (today.getTime() - new Date(today.getFullYear(), 0, 0).getTime()) / 1000 / 60 / 60 / 24
  );
  const index = Math.abs(dayOfYear) % HERO_BACKGROUNDS.length;
  return HERO_BACKGROUNDS[index];
}
