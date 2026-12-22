import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  FlatList,
  Image,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { AppColors } from "../../constants/theme";
import { READING_PLANS } from "../../constants/readingPlans";
import { useTheme } from "../../src/contexts/ThemeContext";
import { useUserDatabase } from "../../src/db/UserDatabaseContext";
import {
  getActivePlans,
  getBookmarks,
  getCustomPlans,
  getHighlights,
  getNotes,
  removeBookmark,
  removeHighlight,
  removeNote,
} from "../../src/db/userDb";

type Tab = "bookmarks" | "highlights" | "notes" | "plans";

export default function LibraryScreen() {
  const userDb = useUserDatabase();
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const { colors, isDark } = useTheme();

  const [tab, setTab] = useState<Tab>(
    params.tab && ["bookmarks", "highlights", "notes", "plans"].includes(params.tab)
      ? (params.tab as Tab)
      : "bookmarks"
  );
  const [bookmarks, setBookmarks] = useState<any[]>([]);
  const [highlights, setHighlights] = useState<any[]>([]);
  const [notes, setNotes] = useState<any[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [customPlans, setCustomPlans] = useState<any[]>([]);

  useEffect(() => {
    if (params.tab && ["bookmarks", "highlights", "notes", "plans"].includes(params.tab)) {
      setTab(params.tab as Tab);
    }
  }, [params.tab]);

  const load = useCallback(async () => {
    const [bm, hl, nt, pl, cp] = await Promise.all([
      getBookmarks(userDb),
      getHighlights(userDb),
      getNotes(userDb),
      getActivePlans(userDb),
      getCustomPlans(userDb),
    ]);
    setBookmarks(bm);
    setHighlights(hl);
    setNotes(nt);
    setPlans(pl);
    setCustomPlans(cp);
  }, [userDb]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const confirmDelete = (label: string, onDelete: () => void) => {
    Alert.alert("Delete", `Remove this ${label}?`, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: onDelete },
    ]);
  };

  const styles = makeStyles(colors);

  const tabs: { key: Tab; label: string; icon: string; count: number }[] = [
    { key: "bookmarks", label: "Bookmarks", icon: "bookmark", count: bookmarks.length },
    { key: "highlights", label: "Highlights", icon: "color-fill", count: highlights.length },
    { key: "notes", label: "Notes", icon: "create", count: notes.length },
    { key: "plans", label: "Plans", icon: "calendar", count: plans.length + customPlans.length },
  ];

  const renderBookmark = ({ item }: { item: any }) => (
    <TouchableOpacity
      style={styles.card}
      onPress={() =>
        router.push({
          pathname: "/reader/[bookId]/[chapter]",
          params: { bookId: item.book_id.toString(), chapter: item.chapter.toString(), verse: item.verse.toString() },
        })
      }
    >
      <View style={styles.cardTop}>
        <Text style={styles.ref}>{item.book_name} {item.chapter}:{item.verse}</Text>
        <TouchableOpacity onPress={() => confirmDelete("bookmark", async () => { await removeBookmark(userDb, item.id); load(); })}>
          <Ionicons name="trash-outline" size={16} color={colors.muted} />
        </TouchableOpacity>
      </View>
      <Text style={styles.verseText} numberOfLines={3}>{item.text}</Text>
      <Text style={styles.date}>{new Date(item.created_at).toLocaleDateString()}</Text>
    </TouchableOpacity>
  );

  const renderHighlight = ({ item }: { item: any }) => (
    <TouchableOpacity
      style={[styles.card, { borderLeftWidth: 4, borderLeftColor: item.color }]}
      onPress={() =>
        router.push({
          pathname: "/reader/[bookId]/[chapter]",
          params: { bookId: item.book_id.toString(), chapter: item.chapter.toString(), verse: item.verse.toString() },
        })
      }
    >
      <View style={styles.cardTop}>
        <Text style={styles.ref}>{item.book_name} {item.chapter}:{item.verse}</Text>
        <TouchableOpacity onPress={() => confirmDelete("highlight", async () => { await removeHighlight(userDb, item.id); load(); })}>
          <Ionicons name="trash-outline" size={16} color={colors.muted} />
        </TouchableOpacity>
      </View>
      <Text style={[styles.verseText, { color: item.color }]} numberOfLines={3}>{item.text}</Text>
    </TouchableOpacity>
  );

  const renderNote = ({ item }: { item: any }) => (
    <TouchableOpacity
      style={styles.card}
      onPress={() =>
        router.push({
          pathname: "/reader/[bookId]/[chapter]",
          params: { bookId: item.book_id.toString(), chapter: item.chapter.toString(), verse: item.verse.toString() },
        })
      }
    >
      <View style={styles.cardTop}>
        <Text style={styles.ref}>{item.book_name} {item.chapter}:{item.verse}</Text>
        <TouchableOpacity onPress={() => confirmDelete("note", async () => { await removeNote(userDb, item.id); load(); })}>
          <Ionicons name="trash-outline" size={16} color={colors.muted} />
        </TouchableOpacity>
      </View>
      <Text style={styles.verseText} numberOfLines={2}>{item.verse_text}</Text>
      <View style={styles.noteBubble}>
        <Ionicons name="create-outline" size={12} color="#06D6A0" />
        <Text style={styles.noteText}>{item.note}</Text>
      </View>
      <Text style={styles.date}>{new Date(item.created_at).toLocaleDateString()}</Text>
    </TouchableOpacity>
  );

  const renderPlan = ({ item }: { item: any }) => (
    <TouchableOpacity
      style={styles.card}
      onPress={() => router.push(`/plan/${item.plan_id}`)}
    >
      <View style={styles.cardTop}>
        <Text style={styles.ref}>{item.plan_name}</Text>
        <Ionicons name="chevron-forward" size={16} color={colors.muted} />
      </View>
      <Text style={styles.date}>Started {new Date(item.started_at).toLocaleDateString()}</Text>
    </TouchableOpacity>
  );

  const data = tab === "bookmarks" ? bookmarks : tab === "highlights" ? highlights : tab === "notes" ? notes : plans;
  const renderItem = tab === "bookmarks" ? renderBookmark : tab === "highlights" ? renderHighlight : tab === "notes" ? renderNote : renderPlan;

  return (
    <View style={styles.container}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.background} />

      <View style={styles.header}>
        <Text style={styles.title}>Library</Text>
        <Text style={styles.subtitle}>Your saved scripture & plans</Text>
      </View>

      <View style={styles.tabsSection}>
        <Text style={styles.activeTabLabel}>
          {tabs.find((t) => t.key === tab)?.label}
        </Text>
        <View style={styles.tabs}>
          {tabs.map((t) => (
            <TouchableOpacity
              key={t.key}
              style={[styles.tabBtn, tab === t.key && styles.tabActive]}
              onPress={() => setTab(t.key)}
            >
              <Ionicons name={t.icon as any} size={20} color={tab === t.key ? "#FF6B35" : colors.muted} />
              {t.count > 0 && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{t.count}</Text>
                </View>
              )}
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {tab === "plans" ? (
        <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
          {/* Create plan button */}
          <TouchableOpacity
            style={styles.createPlanBtn}
            onPress={() => router.push("/plan/create" as any)}
          >
            <Ionicons name="add-circle-outline" size={20} color="#FF6B35" />
            <Text style={styles.createPlanText}>Create Custom Plan</Text>
          </TouchableOpacity>

          {/* Enrolled plans */}
          {plans.length > 0 && (
            <View style={styles.planSectionGroup}>
              <Text style={styles.planSectionLabel}>CURRENTLY ENROLLED</Text>
              {plans.map((item) => (
                <TouchableOpacity
                  key={item.id}
                  style={styles.card}
                  onPress={() =>
                    router.push({
                      pathname: "/plan/[planId]",
                      params: { planId: item.plan_id },
                    })
                  }
                >
                  <View style={styles.cardTop}>
                    <Text style={styles.ref}>{item.plan_name}</Text>
                    <Ionicons name="chevron-forward" size={16} color={colors.muted} />
                  </View>
                  <Text style={styles.date}>Started {new Date(item.started_at).toLocaleDateString()}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}

          {/* Custom plans */}
          {customPlans.length > 0 && (
            <View style={styles.planSectionGroup}>
              <Text style={styles.planSectionLabel}>MY CUSTOM PLANS</Text>
              {customPlans.map((item) => (
                <TouchableOpacity
                  key={item.plan_id}
                  style={[styles.card, { borderLeftWidth: 3, borderLeftColor: item.color }]}
                  onPress={() =>
                    router.push({
                      pathname: "/plan/[planId]",
                      params: { planId: item.plan_id },
                    })
                  }
                >
                  <View style={styles.cardTop}>
                    <Text style={styles.planEmoji}>{item.icon}</Text>
                    <Text style={[styles.ref, { flex: 1 }]}>{item.name}</Text>
                    <Ionicons name="chevron-forward" size={16} color={colors.muted} />
                  </View>
                  <Text style={styles.date}>Created {new Date(item.created_at).toLocaleDateString()}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}

          {/* Available Reading Plans */}
          <View style={styles.planSectionGroup}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.planSectionLabel}>AVAILABLE READING PLANS</Text>
              <Text style={styles.planSectionCount}>{READING_PLANS.length} plans</Text>
            </View>

            {READING_PLANS.map((planItem) => {
              const isEnrolled = plans.some((p) => p.plan_id === planItem.id);
              return (
                <TouchableOpacity
                  key={planItem.id}
                  style={styles.featuredPlanCard}
                  activeOpacity={0.88}
                  onPress={() =>
                    router.push({
                      pathname: "/plan/[planId]",
                      params: { planId: planItem.id },
                    })
                  }
                >
                  {planItem.imageSource && (
                    <Image
                      source={planItem.imageSource}
                      style={StyleSheet.absoluteFillObject}
                      resizeMode="cover"
                    />
                  )}
                  <LinearGradient
                    colors={["rgba(18, 12, 28, 0.42)", "rgba(10, 6, 18, 0.9)"]}
                    style={StyleSheet.absoluteFillObject}
                  />
                  <View style={styles.featuredPlanCardContent}>
                    <View style={styles.featuredPlanTop}>
                      <View
                        style={[
                          styles.planIconCircle,
                          {
                            backgroundColor: planItem.color + "33",
                            borderColor: planItem.color + "66",
                          },
                        ]}
                      >
                        <Text style={styles.planIconEmoji}>{planItem.icon}</Text>
                      </View>
                      <View style={styles.planBadgeRow}>
                        <View style={styles.planDurationBadge}>
                          <Ionicons name="time-outline" size={12} color="#FFFFFF" />
                          <Text style={styles.planDurationText}>{planItem.duration}</Text>
                        </View>
                        {isEnrolled && (
                          <View style={styles.enrolledBadge}>
                            <Ionicons name="checkmark-circle" size={12} color="#34D399" />
                            <Text style={styles.enrolledBadgeText}>Enrolled</Text>
                          </View>
                        )}
                      </View>
                    </View>

                    <Text style={styles.featuredPlanTitle}>{planItem.name}</Text>
                    <Text style={styles.featuredPlanDesc} numberOfLines={2}>
                      {planItem.description}
                    </Text>

                    <View style={styles.featuredPlanFooter}>
                      <Text style={[styles.featuredPlanAction, { color: planItem.color }]}>
                        {isEnrolled ? "Continue Plan" : "View Plan"} →
                      </Text>
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>
      ) : (
        <FlatList
          data={data}
          keyExtractor={(item) => item.id.toString()}
          contentContainerStyle={styles.list}
          renderItem={renderItem as any}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyIcon}>
                {tab === "bookmarks" ? "🔖" : tab === "highlights" ? "🎨" : "📝"}
              </Text>
              <Text style={styles.emptyText}>No {tab} yet</Text>
              <Text style={styles.emptySub}>
                {tab === "bookmarks"
                  ? "Tap a verse while reading to bookmark it"
                  : tab === "highlights"
                    ? "Tap a verse to highlight it with a color"
                    : "Tap a verse to add a note"}
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

function makeStyles(c: AppColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.background },
    header: { paddingHorizontal: 24, paddingTop: 60, paddingBottom: 16 },
    title: { fontFamily: "Syne-Bold", fontSize: 32, color: c.text },
    subtitle: { fontFamily: "DMSans-Regular", fontSize: 13, color: c.muted, marginTop: 4 },

    tabsSection: { paddingHorizontal: 24, marginBottom: 20 },
    activeTabLabel: { fontFamily: "Syne-Bold", fontSize: 18, color: "#FF6B35", marginBottom: 10 },
    tabs: { flexDirection: "row", gap: 8 },
    tabBtn: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      paddingVertical: 10,
      borderRadius: 12,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.border,
    },
    tabActive: { borderColor: "#FF6B35", backgroundColor: "#FF6B3511" },
    badge: { backgroundColor: "#FF6B35", borderRadius: 10, paddingHorizontal: 6, paddingVertical: 1 },
    badgeText: { fontFamily: "DMSans-Medium", fontSize: 10, color: "#fff" },

    list: { paddingHorizontal: 24, paddingBottom: 40 },
    card: {
      backgroundColor: c.surface,
      borderRadius: 14,
      padding: 16,
      marginBottom: 12,
      borderWidth: 1,
      borderColor: c.border,
    },
    cardTop: { flexDirection: "row", justifyContent: "space-between", marginBottom: 8 },
    ref: { fontFamily: "Syne-Bold", fontSize: 13, color: "#FF6B35" },
    verseText: { fontFamily: "Lora-Regular", fontSize: 14, color: c.text, lineHeight: 22 },
    date: { fontFamily: "DMSans-Regular", fontSize: 11, color: c.muted, marginTop: 8 },
    noteBubble: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 6,
      backgroundColor: "#06D6A011",
      borderRadius: 8,
      padding: 10,
      marginTop: 10,
    },
    noteText: { fontFamily: "DMSans-Regular", fontSize: 13, color: "#06D6A0", flex: 1 },

    createPlanBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      padding: 14,
      borderRadius: 14,
      borderWidth: 1.5,
      borderColor: "#FF6B3544",
      backgroundColor: "#FF6B3511",
      marginBottom: 16,
    },
    createPlanText: { fontFamily: "DMSans-Medium", fontSize: 14, color: "#FF6B35" },

    planSectionGroup: {
      marginBottom: 16,
    },
    planSectionLabel: {
      fontFamily: "DMSans-Medium",
      fontSize: 11,
      color: c.muted,
      letterSpacing: 1,
      marginBottom: 8,
      marginTop: 4,
    },
    sectionHeaderRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginTop: 8,
      marginBottom: 10,
    },
    planSectionCount: {
      fontFamily: "DMSans-Medium",
      fontSize: 11,
      color: c.muted,
    },
    planEmoji: { fontSize: 16, marginRight: 4 },

    featuredPlanCard: {
      borderRadius: 16,
      marginBottom: 14,
      overflow: "hidden",
      borderWidth: 1,
      borderColor: "rgba(255, 255, 255, 0.12)",
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.18,
      shadowRadius: 8,
      elevation: 4,
    },
    featuredPlanCardContent: {
      padding: 16,
    },
    featuredPlanTop: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 12,
    },
    planIconCircle: {
      width: 38,
      height: 38,
      borderRadius: 12,
      borderWidth: 1,
      justifyContent: "center",
      alignItems: "center",
    },
    planIconEmoji: {
      fontSize: 18,
    },
    planBadgeRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    planDurationBadge: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      backgroundColor: "rgba(255, 255, 255, 0.16)",
      paddingHorizontal: 8,
      paddingVertical: 3.5,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: "rgba(255, 255, 255, 0.2)",
    },
    planDurationText: {
      fontFamily: "DMSans-Medium",
      fontSize: 11,
      color: "#FFFFFF",
    },
    enrolledBadge: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      backgroundColor: "rgba(16, 185, 129, 0.25)",
      paddingHorizontal: 8,
      paddingVertical: 3.5,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: "rgba(16, 185, 129, 0.45)",
    },
    enrolledBadgeText: {
      fontFamily: "Syne-Bold",
      fontSize: 11,
      color: "#34D399",
    },
    featuredPlanTitle: {
      fontFamily: "Syne-Bold",
      fontSize: 16,
      color: "#FFFFFF",
      marginBottom: 4,
      textShadowColor: "rgba(0, 0, 0, 0.5)",
      textShadowOffset: { width: 0, height: 1 },
      textShadowRadius: 2,
    },
    featuredPlanDesc: {
      fontFamily: "DMSans-Regular",
      fontSize: 12.5,
      color: "rgba(255, 255, 255, 0.85)",
      lineHeight: 18,
      marginBottom: 10,
    },
    featuredPlanFooter: {
      flexDirection: "row",
      justifyContent: "flex-end",
      alignItems: "center",
      paddingTop: 8,
      borderTopWidth: 1,
      borderTopColor: "rgba(255, 255, 255, 0.12)",
    },
    featuredPlanAction: {
      fontFamily: "Syne-Bold",
      fontSize: 12.5,
      letterSpacing: 0.3,
    },

    empty: { alignItems: "center", paddingTop: 80 },
    emptyIcon: { fontSize: 40, marginBottom: 12 },
    emptyText: { fontFamily: "Syne-Bold", fontSize: 18, color: c.text, marginBottom: 6 },
    emptySub: { fontFamily: "DMSans-Regular", fontSize: 13, color: c.muted, textAlign: "center", maxWidth: 260 },
  });
}

