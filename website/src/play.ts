export const storeUrl =
    "https://play.google.com/store/apps/details?id=com.nyandiekdev.zoebible";

// The referrer shows up in Play Console acquisition reports
export const playUrl = (campaign: string) =>
    `${storeUrl}&referrer=${encodeURIComponent(
        `utm_source=website&utm_medium=referral&utm_campaign=${campaign}`,
    )}`;