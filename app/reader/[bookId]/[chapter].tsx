import { Ionicons } from "@expo/vector-icons";
import { FlashList } from "@shopify/flash-list";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Clipboard,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  ScrollView,
  Share,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, { SlideInLeft, SlideInRight } from "react-native-reanimated";
import MoreVerseActionsModal from "../../../components/MoreVerseActionsModal";
import ParallelTranslationModal from "../../../components/ParallelTranslationModal";
import StudyDrawer from "../../../components/StudyDrawer";
import VerseShareStudio from "../../../components/VerseShareStudio";
import { READING_PLANS } from "../../../constants/readingPlans";
import { AppColors, READER_FONTS, ReaderFontId } from "../../../constants/theme";
import { useDatabase } from "../../../src/db";
import { useTheme } from "../../../src/contexts/ThemeContext";
import {
  Book,
  ChapterVerse,
  getBooks,
  getChapter,
  getChapterCount,
} from "../../../src/db/queries";
import { useUserDatabase } from "../../../src/db/UserDatabaseContext";
import {
  addBookmark,
  addHighlight,
  addNote,
  getBookmarksByChapter,
  getCustomPlan,
  getHighlightsByChapter,
  getNotesByChapter,
  getProgress,
  isPlanEnrolled,
  markChapterComplete,
  removeBookmarkByVerse,
  removeHighlightByVerse,
} from "../../../src/db/userDb";
import { AVAILABLE_TRANSLATIONS, TranslationId } from "../../../src/data/translations";
import { updateStreak } from "../../../src/utils/streak";

const HIGHLIGHT_COLORS = ["#FF6B35", "#7C3AED", "#06D6A0", "#F59E0B", "#EC4899"];

export default function ChapterScreen() {
  const db = useDatabase();
  const userDb = useUserDatabase();
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const {
    bookId,
    chapter: initialChapter,
    verse: targetVerse,
    translation: requestedTranslation,
    fromPlan,
    planName,
    planDay,
  } = useLocalSearchParams<{
    bookId: string;
    chapter: string;
    verse?: string;
    translation?: TranslationId;
    fromPlan?: string;
    planName?: string;
    planDay?: string;
  }>();

  const bookIdNum = parseInt(bookId);

  // Plan Companion State
  const [planDaySchedule, setPlanDaySchedule] = useState<{ bookId: number; bookName: string; chapter: number }[]>([]);
  const [isPlanChapterCompleted, setIsPlanChapterCompleted] = useState(false);

  // Chapter state
  const [currentChapter, setCurrentChapter] = useState(parseInt(initialChapter));
  const [slideDir, setSlideDir] = useState<"next" | "prev">("next");

  const [loadedChapter, setLoadedChapter] = useState<{
    bookId: number; chapter: number; translation: TranslationId; verses: ChapterVerse[];
  } | null>(null);
  const [jump, setJump] = useState({ verse: Number(targetVerse) || null, id: 0 });
  const [showJumpHighlight, setShowJumpHighlight] = useState(true);
  const [markingRead, setMarkingRead] = useState(false);
  const [book, setBook] = useState<Book | null>(null);
  const [selectedVerse, setSelectedVerse] = useState<ChapterVerse | null>(null);
  const [fontSize, setFontSize] = useState(18);
  const [readerFontId, setReaderFontId] = useState<ReaderFontId>("literata");
  const [lineSpacing, setLineSpacing] = useState<"standard" | "compact" | "relaxed">("standard");
  const [showVerseNumbers, setShowVerseNumbers] = useState(true);
  const [activeTranslation, setActiveTranslation] = useState<TranslationId | null>(
    requestedTranslation === "BSB" || requestedTranslation === "WEB" || requestedTranslation === "KJV"
      ? requestedTranslation
      : null
  );

  // Annotation states
  const [chapterHighlights, setChapterHighlights] = useState<Record<number, string>>({});
  const [chapterBookmarks, setChapterBookmarks] = useState<Set<number>>(new Set());
  const [chapterNotes, setChapterNotes] = useState<Set<number>>(new Set());

  // Modals & Drawers
  const [noteModal, setNoteModal] = useState(false);
  const [noteText, setNoteText] = useState("");
  const [studyDrawerVisible, setStudyDrawerVisible] = useState(false);
  const [studyInitialTab, setStudyInitialTab] = useState<"crossref" | "lexicon">("crossref");
  const [shareStudioVisible, setShareStudioVisible] = useState(false);
  const [parallelModalVisible, setParallelModalVisible] = useState(false);
  const [moreActionsVisible, setMoreActionsVisible] = useState(false);
  const [typographyModalVisible, setTypographyModalVisible] = useState(false);
  const [translationModalVisible, setTranslationModalVisible] = useState(false);
  const [toast, setToast] = useState("");
  const [totalChapters, setTotalChapters] = useState(0);

  // Refs for swipe responder
  const currentChapterRef = useRef(currentChapter);
  const totalChaptersRef = useRef(0);
  useEffect(() => { currentChapterRef.current = currentChapter; }, [currentChapter]);
  useEffect(() => { totalChaptersRef.current = totalChapters; }, [totalChapters]);

  // Load user preferences & translation
  useEffect(() => {
    Promise.all([
      AsyncStorage.getItem("reader_font_size"),
      AsyncStorage.getItem("reader_font_id"),
      AsyncStorage.getItem("reader_line_spacing"),
      AsyncStorage.getItem("show_verse_numbers"),
      AsyncStorage.getItem("active_translation"),
    ]).then(([fs, fontId, ls, svn, trans]) => {
      const size = Number(fs);
      if (size >= 14 && size <= 28) setFontSize(size);
      if (fontId && (fontId === "literata" || fontId === "lora" || fontId === "garamond" || fontId === "dmsans")) {
        setReaderFontId(fontId as ReaderFontId);
      }
      if (ls && (ls === "standard" || ls === "compact" || ls === "relaxed")) {
        setLineSpacing(ls);
      }
      if (svn !== null) setShowVerseNumbers(svn !== "false");
      setActiveTranslation((current) => current ?? (trans === "KJV" || trans === "WEB" ? trans : "BSB"));
    }).catch(() => setActiveTranslation((current) => current ?? "BSB"));
  }, []);

  // Load book info & chapter count
  useEffect(() => {
    getBooks(db).then((books) => {
      const found = books.find((b) => b.id === bookIdNum) || null;
      setBook(found);
    });
    getChapterCount(db, bookIdNum).then((count) => {
      setTotalChapters(count);
      totalChaptersRef.current = count;
    });
  }, [bookId]);

  // Refresh chapter annotations
  const refreshAnnotations = useCallback(async (bId: number, chap: number) => {
    const [hlRows, bmRows, ntRows] = await Promise.all([
      getHighlightsByChapter(userDb, bId, chap),
      getBookmarksByChapter(userDb, bId, chap),
      getNotesByChapter(userDb, bId, chap),
    ]);

    const hlMap: Record<number, string> = {};
    hlRows.forEach((r) => { hlMap[r.verse] = r.color; });
    setChapterHighlights(hlMap);
    setChapterBookmarks(new Set(bmRows.map((r) => r.verse)));
    setChapterNotes(new Set(ntRows.map((r) => r.verse)));
  }, [userDb]);

  useEffect(() => {
    if (!activeTranslation) return;
    let current = true;
    getChapter(db, bookIdNum, currentChapter, activeTranslation).then((rows) => {
      if (!current) return;
      setLoadedChapter({ bookId: bookIdNum, chapter: currentChapter, translation: activeTranslation, verses: rows });
    }).catch(() => {
      if (current) setLoadedChapter({ bookId: bookIdNum, chapter: currentChapter, translation: activeTranslation, verses: [] });
    });
    return () => { current = false; };
  }, [db, bookIdNum, currentChapter, activeTranslation]);

  useEffect(() => {
    refreshAnnotations(bookIdNum, currentChapter);
  }, [bookIdNum, currentChapter, refreshAnnotations]);

  const verses = loadedChapter?.bookId === bookIdNum && loadedChapter.chapter === currentChapter
    && loadedChapter.translation === activeTranslation ? loadedChapter.verses : null;
  const jumpIndex = jump.verse === null ? -1 : verses?.findIndex((row) => row.verse === jump.verse) ?? -1;

  // Update last read
  useEffect(() => {
    if (book) {
      AsyncStorage.setItem(
        "last_read",
        JSON.stringify({ bookId: bookIdNum, bookName: book.name, chapter: currentChapter }),
      );
    }
  }, [book, currentChapter]);

  // Load plan companion data if opened from a reading plan
  useEffect(() => {
    if (!fromPlan || !planDay) return;
    const dayNum = parseInt(planDay);

    const stdPlan = READING_PLANS.find((p) => p.id === fromPlan);
    if (stdPlan) {
      const dayData = stdPlan.days.find((d) => d.day === dayNum);
      if (dayData) setPlanDaySchedule(dayData.readings);
    } else {
      getCustomPlan(userDb, fromPlan).then((row) => {
        if (row) {
          try {
            const days = JSON.parse(row.days);
            const dayData = days.find((d: any) => d.day === dayNum);
            if (dayData) setPlanDaySchedule(dayData.readings);
          } catch {}
        }
      });
    }

    getProgress(userDb, fromPlan).then((rows) => {
      const isDone = rows.some(
        (r) =>
          r.day === dayNum &&
          r.book_id === bookIdNum &&
          r.chapter === currentChapter &&
          r.completed === 1
      );
      setIsPlanChapterCompleted(isDone);
    });
  }, [fromPlan, planDay, currentChapter, bookIdNum]);

  const handleCompletePlanReading = async () => {
    if (!fromPlan || !planDay || !book) return;
    const dayNum = parseInt(planDay);

    await markChapterComplete(
      userDb,
      fromPlan,
      dayNum,
      bookIdNum,
      book.name,
      currentChapter
    );
    setIsPlanChapterCompleted(true);
    await updateStreak();

    // Look for next reading in this day's schedule
    const currentIdx = planDaySchedule.findIndex(
      (r) => r.bookId === bookIdNum && r.chapter === currentChapter
    );

    if (currentIdx !== -1 && currentIdx < planDaySchedule.length - 1) {
      const next = planDaySchedule[currentIdx + 1];
      showToast(`✓ Marked Read! Next: ${next.bookName} ${next.chapter}`);
      setTimeout(() => {
        router.replace({
          pathname: "/reader/[bookId]/[chapter]",
          params: {
            bookId: next.bookId.toString(),
            chapter: next.chapter.toString(),
            fromPlan,
            planName,
            planDay,
          },
        });
      }, 350);
    } else {
      showToast(`🎉 Day ${planDay} readings complete!`);
    }
  };

  const goToChapter = useCallback((newChapter: number, direction: "next" | "prev", targetV?: number) => {
    const total = totalChaptersRef.current;
    if (newChapter < 1 || newChapter > total) return;
    setSlideDir(direction);
    setSelectedVerse(null);
    setJump((previous) => ({ verse: targetV ?? null, id: previous.id + 1 }));
    setShowJumpHighlight(true);
    setCurrentChapter(newChapter);
  }, []);

  const swipeResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, { dx, dy }) =>
        Math.abs(dx) > Math.abs(dy) * 1.5 && Math.abs(dx) > 25,
      onPanResponderRelease: (_, { dx }) => {
        const cur = currentChapterRef.current;
        const total = totalChaptersRef.current;
        if (dx < -60 && cur < total) goToChapter(cur + 1, "next");
        else if (dx > 60 && cur > 1) goToChapter(cur - 1, "prev");
      },
    }),
  ).current;

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2000);
  };

  const handleMarkAsRead = async () => {
    if (markingRead) return;
    setMarkingRead(true);
    try {
      await updateStreak();
      showToast("Today’s reading complete");
    } catch {
      showToast("Couldn’t save reading progress. Try again.");
    } finally {
      setMarkingRead(false);
    }
  };

  const handleToggleBookmark = async () => {
    if (!selectedVerse) return;
    const isBm = chapterBookmarks.has(selectedVerse.verse);
    if (isBm) {
      await removeBookmarkByVerse(userDb, selectedVerse.book_id, selectedVerse.chapter, selectedVerse.verse);
      showToast("Bookmark removed");
    } else {
      await addBookmark(userDb, {
        book_id: selectedVerse.book_id,
        book_name: selectedVerse.book_name,
        chapter: selectedVerse.chapter,
        verse: selectedVerse.verse,
        text: selectedVerse.text,
      });
      showToast("Bookmarked ✓");
    }
    refreshAnnotations(bookIdNum, currentChapter);
  };

  const handleHighlight = async (color: string) => {
    if (!selectedVerse) return;
    await addHighlight(userDb, {
      book_id: selectedVerse.book_id,
      book_name: selectedVerse.book_name,
      chapter: selectedVerse.chapter,
      verse: selectedVerse.verse,
      text: selectedVerse.text,
      color,
    });
    showToast("Highlighted ✓");
    refreshAnnotations(bookIdNum, currentChapter);
  };

  const handleClearHighlight = async () => {
    if (!selectedVerse) return;
    await removeHighlightByVerse(userDb, selectedVerse.book_id, selectedVerse.chapter, selectedVerse.verse);
    showToast("Highlight cleared");
    refreshAnnotations(bookIdNum, currentChapter);
  };

  const handleNote = async () => {
    if (!selectedVerse || !noteText.trim()) return;
    await addNote(userDb, {
      book_id: selectedVerse.book_id,
      book_name: selectedVerse.book_name,
      chapter: selectedVerse.chapter,
      verse: selectedVerse.verse,
      verse_text: selectedVerse.text,
      note: noteText.trim(),
    });
    setNoteText("");
    setNoteModal(false);
    showToast("Note saved ✓");
    refreshAnnotations(bookIdNum, currentChapter);
  };

  const handleShare = async (verse: ChapterVerse) => {
    const text = verse.text;
    await Share.share({
      message: `"${text}" — ${verse.book_name} ${verse.chapter}:${verse.verse} (${activeTranslation})`,
    });
  };

  const handleCopy = async (verse: ChapterVerse) => {
    const text = verse.text;
    if (Platform.OS === "web") {
      navigator.clipboard?.writeText(`"${text}" — ${verse.book_name} ${verse.chapter}:${verse.verse} (${activeTranslation})`);
    } else {
      Clipboard.setString(`"${text}" — ${verse.book_name} ${verse.chapter}:${verse.verse} (${activeTranslation})`);
    }
    showToast("Copied to clipboard ✓");
  };

  const handleOpenStudyDrawer = (tab: "crossref" | "lexicon") => {
    setStudyInitialTab(tab);
    setStudyDrawerVisible(true);
  };

  const handleNavigateFromStudy = (toBookId: number, toChapter: number, toVerse: number) => {
    if (toBookId === bookIdNum) {
      goToChapter(toChapter, toChapter > currentChapter ? "next" : "prev", toVerse);
    } else {
      router.push({
        pathname: "/reader/[bookId]/[chapter]",
        params: {
          bookId: toBookId.toString(),
          chapter: toChapter.toString(),
          verse: toVerse.toString(),
          translation: activeTranslation ?? undefined,
        },
      });
    }
  };

  const activeFont = READER_FONTS.find((f) => f.id === readerFontId) || READER_FONTS[0];
  const activeFontFamily = activeFont.regular;

  const getLineHeight = (size: number) => {
    if (lineSpacing === "compact") return Math.round(size * 1.45);
    if (lineSpacing === "relaxed") return Math.round(size * 1.88);
    return Math.round(size * 1.64);
  };

  const handleSelectFont = (fontId: ReaderFontId) => {
    setReaderFontId(fontId);
    AsyncStorage.setItem("reader_font_id", fontId);
  };

  const handleSelectLineSpacing = (spacing: "standard" | "compact" | "relaxed") => {
    setLineSpacing(spacing);
    AsyncStorage.setItem("reader_line_spacing", spacing);
  };

  const handleToggleVerseNumbers = () => {
    setShowVerseNumbers((prev) => {
      const next = !prev;
      AsyncStorage.setItem("show_verse_numbers", next.toString());
      return next;
    });
  };

  const handleSelectTranslation = (transId: TranslationId) => {
    setSelectedVerse(null);
    setActiveTranslation(transId);
    AsyncStorage.setItem("active_translation", transId);
    setTranslationModalVisible(false);
    showToast(`Switched to ${transId}`);
  };

  const styles = makeStyles(colors);

  const renderVerse = useCallback(
    ({ item }: { item: ChapterVerse }) => {
      const isSelected = selectedVerse?.verse === item.verse;
      const highlightColor = chapterHighlights[item.verse];
      const isBookmarked = chapterBookmarks.has(item.verse);
      const hasNote = chapterNotes.has(item.verse);
      const displayedText = item.text;

      return (
        <TouchableOpacity
          style={[
            styles.verseRow,
            (isSelected || (showJumpHighlight && jump.verse === item.verse)) && styles.verseSelected,
            highlightColor
              ? { backgroundColor: highlightColor + "18", borderLeftWidth: 3, borderLeftColor: highlightColor }
              : undefined,
          ]}
          onPress={() => {
            setShowJumpHighlight(false);
            setSelectedVerse((prev) => (prev?.verse === item.verse ? null : item));
          }}
          activeOpacity={0.7}
        >
          {/* Verse Number & Badges */}
          <View style={styles.verseMetaColumn}>
            {showVerseNumbers && (
              <Text style={styles.verseNumber}>{item.verse}</Text>
            )}
            {isBookmarked && (
              <Ionicons name="bookmark" size={10} color="#FF6B35" style={{ marginTop: 2 }} />
            )}
            {hasNote && (
              <Ionicons name="create" size={10} color="#06D6A0" style={{ marginTop: 2 }} />
            )}
          </View>

          {/* Verse Text */}
          <Text
            style={[
              styles.verseText,
              {
                fontSize,
                fontFamily: activeFontFamily,
                lineHeight: getLineHeight(fontSize),
              },
            ]}
          >
            {displayedText}
          </Text>

          {/* Clean, Uncongested Action Bar when Verse is Selected */}
          {isSelected && (
            <View style={styles.verseActions}>
              {/* Color Highlighting Palette Row */}
              <View style={styles.colorRow}>
                {HIGHLIGHT_COLORS.map((color) => (
                  <TouchableOpacity
                    key={color}
                    style={[
                      styles.colorDot,
                      { backgroundColor: color },
                      highlightColor === color && styles.colorDotSelected,
                    ]}
                    onPress={() => handleHighlight(color)}
                  />
                ))}
                {highlightColor && (
                  <TouchableOpacity
                    style={styles.clearHighlightBtn}
                    onPress={handleClearHighlight}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons name="close-circle-outline" size={22} color={colors.muted} />
                  </TouchableOpacity>
                )}
              </View>

              {/* Primary 4 Action Buttons: Note, Bookmark, Cross-Ref, More */}
              <View style={styles.actionRow}>
                {/* Note Creator */}
                <TouchableOpacity style={styles.actionBtn} onPress={() => setNoteModal(true)}>
                  <View style={[styles.actionIconBox, { backgroundColor: "#06D6A018" }]}>
                    <Ionicons name="create-outline" size={18} color="#06D6A0" />
                  </View>
                  <Text style={styles.actionLabel}>Note</Text>
                </TouchableOpacity>

                {/* Bookmark Toggle */}
                <TouchableOpacity style={styles.actionBtn} onPress={handleToggleBookmark}>
                  <View style={[styles.actionIconBox, { backgroundColor: isBookmarked ? "#FF6B3522" : colors.background }]}>
                    <Ionicons
                      name={isBookmarked ? "bookmark" : "bookmark-outline"}
                      size={18}
                      color={isBookmarked ? "#FF6B35" : colors.text}
                    />
                  </View>
                  <Text style={styles.actionLabel}>{isBookmarked ? "Saved" : "Bookmark"}</Text>
                </TouchableOpacity>

                {/* Cross References / Study */}
                <TouchableOpacity
                  style={styles.actionBtn}
                  onPress={() => handleOpenStudyDrawer("crossref")}
                >
                  <View style={[styles.actionIconBox, { backgroundColor: "#38BDF818" }]}>
                    <Ionicons name="git-compare-outline" size={18} color="#38BDF8" />
                  </View>
                  <Text style={styles.actionLabel}>Cross-Refs</Text>
                </TouchableOpacity>

                {/* More Options (Word Study, Compare, Card, Share, Copy) */}
                <TouchableOpacity
                  style={styles.actionBtn}
                  onPress={() => setMoreActionsVisible(true)}
                >
                  <View style={[styles.actionIconBox, { backgroundColor: "#7C3AED18" }]}>
                    <Ionicons name="ellipsis-horizontal" size={18} color="#7C3AED" />
                  </View>
                  <Text style={styles.actionLabel}>More</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </TouchableOpacity>
      );
    },
    [selectedVerse, jump.verse, showJumpHighlight, fontSize, activeFontFamily, lineSpacing, chapterHighlights, chapterBookmarks, chapterNotes, showVerseNumbers, activeTranslation, styles, colors]
  );

  return (
    <View style={styles.container}>
      <StatusBar
        barStyle={isDark ? "light-content" : "dark-content"}
        backgroundColor={colors.surface}
      />
      <Stack.Screen
        options={{
          title: `${book?.name || ""} ${currentChapter}`,
          headerRight: () => (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginRight: 6 }}>
              {/* Translation Badge Button */}
              <TouchableOpacity
                style={styles.translationBadge}
                activeOpacity={0.7}
                onPress={() => setTranslationModalVisible(true)}
              >
                <Text style={styles.translationBadgeText}>{activeTranslation}</Text>
              </TouchableOpacity>

              {/* Typography & Appearance Trigger */}
              <TouchableOpacity
                style={styles.headerFontBtn}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Reading appearance"
                onPress={() => setTypographyModalVisible(true)}
              >
                <Text style={styles.headerFontBtnText}>Aa</Text>
              </TouchableOpacity>
            </View>
          ),
        }}
      />

      {/* Chapter Navigation Bar */}
      <View style={styles.chapterNav}>
        <TouchableOpacity
          style={[styles.navBtn, currentChapter <= 1 && styles.navBtnDisabled]}
          onPress={() => goToChapter(currentChapter - 1, "prev")}
          disabled={currentChapter <= 1}
        >
          <Ionicons
            name="chevron-back"
            size={18}
            color={currentChapter <= 1 ? colors.border : "#FF6B35"}
          />
          <Text style={[styles.navBtnText, currentChapter <= 1 && { color: colors.border }]}>
            Prev
          </Text>
        </TouchableOpacity>

        <Text style={styles.chapterIndicator}>
          {currentChapter} / {totalChapters}
        </Text>

        <TouchableOpacity
          style={[styles.navBtn, currentChapter >= totalChapters && styles.navBtnDisabled]}
          onPress={() => goToChapter(currentChapter + 1, "next")}
          disabled={currentChapter >= totalChapters}
        >
          <Text
            style={[styles.navBtnText, currentChapter >= totalChapters && { color: colors.border }]}
          >
            Next
          </Text>
          <Ionicons
            name="chevron-forward"
            size={18}
            color={currentChapter >= totalChapters ? colors.border : "#FF6B35"}
          />
        </TouchableOpacity>
      </View>

      {/* Verse List with Animated Slide */}
      <Animated.View
        key={currentChapter}
        style={{ flex: 1 }}
        entering={slideDir === "prev" ? SlideInRight.duration(220) : SlideInLeft.duration(220)}
        {...swipeResponder.panHandlers}
      >
        {verses && (
          <FlashList
            key={jump.id}
            data={verses}
            initialScrollIndex={jumpIndex >= 0 ? jumpIndex : undefined}
            keyExtractor={(item) => item.id.toString()}
            contentContainerStyle={styles.content}
            renderItem={renderVerse}
            ListHeaderComponent={jump.verse !== null && jumpIndex < 0 ? (
              <Text accessibilityLiveRegion="polite" style={styles.readerStatus}>
                Verse {jump.verse} is unavailable in {activeTranslation}.
              </Text>
            ) : null}
            ListEmptyComponent={(
              <Text style={styles.readerStatus}>This chapter is unavailable.</Text>
            )}
            ListFooterComponent={!fromPlan && verses.length > 0 ? (
              <TouchableOpacity
                accessibilityRole="button"
                style={styles.markAsRead}
                onPress={handleMarkAsRead}
                disabled={markingRead}
              >
                <Ionicons name="checkmark-circle-outline" size={20} color={colors.text} />
                <Text style={styles.readerStatus}>Mark as read</Text>
              </TouchableOpacity>
            ) : null}
          />
        )}
      </Animated.View>

      {/* In-Reader Reading Plan Companion Bar */}
      {fromPlan && (
        <View style={styles.planCompanionBar}>
          <View style={{ flex: 1 }}>
            <Text style={styles.planCompanionSub}>
              {planName || "Reading Plan"} • Day {planDay}
            </Text>
            <Text style={styles.planCompanionTitle} numberOfLines={1}>
              {book?.name} {currentChapter}
            </Text>
          </View>
          <TouchableOpacity
            style={[
              styles.planCompanionBtn,
              isPlanChapterCompleted && styles.planCompanionBtnDone,
            ]}
            onPress={handleCompletePlanReading}
          >
            <Ionicons
              name={isPlanChapterCompleted ? "checkmark-circle" : "checkmark-circle-outline"}
              size={18}
              color="#fff"
            />
            <Text style={styles.planCompanionBtnText}>
              {isPlanChapterCompleted ? "Completed" : "Complete & Next"}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Floating Toast */}
      {toast !== "" && (
        <View style={styles.toast}>
          <Text style={styles.toastText}>{toast}</Text>
        </View>
      )}

      {/* Study Drawer (Cross-References & Strong's Lexicon) */}
      <StudyDrawer
        visible={studyDrawerVisible}
        verse={selectedVerse}
        db={db}
        initialTab={studyInitialTab}
        onClose={() => setStudyDrawerVisible(false)}
        onNavigateToPassage={handleNavigateFromStudy}
      />

      {/* More Actions Modal */}
      <MoreVerseActionsModal
        visible={moreActionsVisible}
        verse={selectedVerse}
        isHighlighted={selectedVerse ? !!chapterHighlights[selectedVerse.verse] : false}
        onClose={() => setMoreActionsVisible(false)}
        onOpenWordStudy={() => handleOpenStudyDrawer("lexicon")}
        onOpenCompare={() => setParallelModalVisible(true)}
        onOpenCardStudio={() => setShareStudioVisible(true)}
        onCopyVerse={() => selectedVerse && handleCopy(selectedVerse)}
        onShareVerse={() => selectedVerse && handleShare(selectedVerse)}
        onClearHighlight={handleClearHighlight}
      />

      {/* Parallel Translation Comparison Modal */}
      <ParallelTranslationModal
        visible={parallelModalVisible}
        verse={selectedVerse}
        onClose={() => setParallelModalVisible(false)}
      />

      {/* Verse Share Card Studio */}
      <VerseShareStudio
        visible={shareStudioVisible}
        verse={selectedVerse}
        onClose={() => setShareStudioVisible(false)}
      />

      {/* Reading Typography & Appearance Sheet */}
      <Modal
        visible={typographyModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setTypographyModalVisible(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setTypographyModalVisible(false)}
        >
          <TouchableOpacity activeOpacity={1} style={[styles.typographySheet, styles.appearanceSheet]}>
            <View style={styles.sheetHandle} />

            <View style={styles.sheetHeaderRow}>
              <View style={{ flex: 1, marginRight: 12 }}>
                <Text style={styles.sheetTitle}>Reading Appearance</Text>
              </View>
              <TouchableOpacity
                style={styles.sheetCloseBtn}
                onPress={() => setTypographyModalVisible(false)}
              >
                <Ionicons name="close" size={18} color={colors.muted} />
              </TouchableOpacity>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled">
              {/* Font Family Selection */}
              <Text style={styles.settingSectionLabel}>TYPEFACE</Text>
              <View style={styles.fontGrid}>
                {READER_FONTS.map((font) => {
                  const isSelected = font.id === readerFontId;
                  return (
                    <TouchableOpacity
                      key={font.id}
                      style={[
                        styles.fontOptionCard,
                        isSelected && styles.fontOptionCardSelected,
                      ]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSelected }}
                      onPress={() => handleSelectFont(font.id)}
                    >
                      <Text
                        style={[
                          styles.fontOptionPreview,
                          { fontFamily: font.regular },
                          isSelected && { color: "#FF6B35" },
                        ]}
                      >
                        Aa
                      </Text>
                      <Text
                        style={[
                          styles.fontOptionName,
                          isSelected && { color: "#FF6B35", fontFamily: "Syne-Bold" },
                        ]}
                      >
                        {font.name}
                      </Text>
                      <Text style={styles.fontOptionCategory}>{font.category}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Font Size Adjuster */}
              <Text style={styles.settingSectionLabel}>FONT SIZE</Text>
              <View style={styles.sizeControlRow}>
                <TouchableOpacity
                  style={[styles.sizeStepBtn, fontSize <= 14 && styles.sizeStepBtnDisabled]}
                  onPress={() => {
                    setFontSize((f) => {
                      const next = Math.max(14, f - 2);
                      AsyncStorage.setItem("reader_font_size", next.toString());
                      return next;
                    });
                  }}
                  disabled={fontSize <= 14}
                >
                  <Text style={styles.sizeStepBtnLabel}>A-</Text>
                </TouchableOpacity>

                <View style={styles.sizeDisplayBox}>
                  <Text style={styles.sizeDisplayText}>{fontSize}</Text>
                </View>

                <TouchableOpacity
                  style={[styles.sizeStepBtn, fontSize >= 28 && styles.sizeStepBtnDisabled]}
                  onPress={() => {
                    setFontSize((f) => {
                      const next = Math.min(28, f + 2);
                      AsyncStorage.setItem("reader_font_size", next.toString());
                      return next;
                    });
                  }}
                  disabled={fontSize >= 28}
                >
                  <Text style={styles.sizeStepBtnLabel}>A+</Text>
                </TouchableOpacity>
              </View>

              {/* Line Spacing */}
              <Text style={styles.settingSectionLabel}>LINE SPACING</Text>
              <View style={styles.segmentRow}>
                {(["compact", "standard", "relaxed"] as const).map((spacing) => (
                  <TouchableOpacity
                    key={spacing}
                    style={[
                      styles.segmentBtn,
                      lineSpacing === spacing && styles.segmentBtnActive,
                    ]}
                    onPress={() => handleSelectLineSpacing(spacing)}
                  >
                    <Text
                      style={[
                        styles.segmentBtnText,
                        lineSpacing === spacing && styles.segmentBtnTextActive,
                      ]}
                    >
                      {spacing.charAt(0).toUpperCase() + spacing.slice(1)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Verse Numbers Switch */}
              <View style={styles.toggleRow}>
                <View>
                  <Text style={styles.toggleTitle}>Verse Numbers</Text>
                  <Text style={styles.toggleSub}>Show superscripts beside verses</Text>
                </View>
                <TouchableOpacity
                  style={[
                    styles.togglePill,
                    showVerseNumbers && styles.togglePillActive,
                  ]}
                  accessibilityRole="switch"
                  accessibilityLabel="Verse numbers"
                  accessibilityState={{ checked: showVerseNumbers }}
                  onPress={handleToggleVerseNumbers}
                >
                  <View
                    style={[
                      styles.toggleCircle,
                      showVerseNumbers && styles.toggleCircleActive,
                    ]}
                  />
                </TouchableOpacity>
              </View>
            </ScrollView>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* Translation Version Selector Sheet */}
      <Modal
        visible={translationModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setTranslationModalVisible(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setTranslationModalVisible(false)}
        >
          <TouchableOpacity activeOpacity={1} style={styles.typographySheet}>
            <View style={styles.sheetHandle} />

            <View style={styles.sheetHeaderRow}>
              <View style={{ flex: 1, marginRight: 12 }}>
                <Text style={styles.sheetTitle}>Bible Translation</Text>
                <Text style={styles.translationSheetSub}>
                  Switch version instantly
                </Text>
              </View>
              <TouchableOpacity
                style={styles.sheetCloseBtn}
                onPress={() => setTranslationModalVisible(false)}
              >
                <Ionicons name="close" size={18} color={colors.muted} />
              </TouchableOpacity>
            </View>

            <View style={styles.translationList}>
              {AVAILABLE_TRANSLATIONS.map((trans) => {
                const isSelected = trans.id === activeTranslation;
                return (
                  <TouchableOpacity
                    key={trans.id}
                    style={[
                      styles.translationCard,
                      isSelected && styles.translationCardSelected,
                    ]}
                    onPress={() => handleSelectTranslation(trans.id)}
                  >
                    <View style={styles.translationCardLeft}>
                      <View
                        style={[
                          styles.translationBadgeIcon,
                          isSelected && styles.translationBadgeIconSelected,
                        ]}
                      >
                        <Text
                          style={[
                            styles.translationBadgeCode,
                            isSelected && styles.translationBadgeCodeSelected,
                          ]}
                        >
                          {trans.name}
                        </Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <View style={styles.translationNameRow}>
                          <Text
                            style={[
                              styles.translationFullName,
                              isSelected && { color: "#FF6B35" },
                            ]}
                          >
                            {trans.fullName}
                          </Text>
                          <Text style={styles.translationYear}>{trans.year}</Text>
                        </View>
                        <Text style={styles.translationDesc} numberOfLines={2}>
                          {trans.description}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.translationRadio}>
                      {isSelected ? (
                        <Ionicons name="checkmark-circle" size={22} color="#FF6B35" />
                      ) : (
                        <Ionicons name="ellipse-outline" size={22} color={colors.border} />
                      )}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* Note Creator Modal */}
      <Modal visible={noteModal} transparent animationType="slide">
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={styles.modalOverlay}
        >
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Add Study Note</Text>
            {selectedVerse && (
              <Text style={styles.modalVerse} numberOfLines={3}>
                "{selectedVerse.text}" — {selectedVerse.book_name}{" "}
                {selectedVerse.chapter}:{selectedVerse.verse}
              </Text>
            )}
            <TextInput
              style={styles.noteInput}
              placeholder="Record your insights, cross references, or prayer..."
              placeholderTextColor={colors.muted}
              multiline
              value={noteText}
              onChangeText={setNoteText}
              autoFocus
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancel}
                onPress={() => {
                  setNoteModal(false);
                  setNoteText("");
                }}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalSave} onPress={handleNote}>
                <Text style={styles.modalSaveText}>Save Note</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

function makeStyles(c: AppColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.background },
    headerFontBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 9,
      paddingVertical: 4.5,
      borderRadius: 8,
      backgroundColor: c.background,
      borderWidth: 1,
      borderColor: c.border,
    },
    headerFontBtnText: { fontFamily: "Syne-Bold", fontSize: 12, color: "#FF6B35" },
    translationBadge: {
      backgroundColor: "#FF6B3518",
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: "#FF6B3544",
    },
    translationBadgeText: { fontFamily: "Syne-Bold", fontSize: 11, color: "#FF6B35" },
    content: { paddingHorizontal: 20, paddingVertical: 16, paddingBottom: 80 },
    readerStatus: { color: c.text, fontFamily: "DMSans-Medium", fontSize: 14 },
    markAsRead: {
      alignSelf: "flex-start",
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      backgroundColor: c.surface,
      borderColor: c.border,
      borderWidth: 1,
      borderRadius: 12,
      padding: 12,
      marginTop: 16,
    },
    verseRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      paddingVertical: 10,
      paddingHorizontal: 12,
      marginBottom: 4,
      borderRadius: 10,
    },
    verseSelected: {
      backgroundColor: c.surface,
      borderLeftWidth: 3,
      borderLeftColor: "#FF6B35",
    },
    verseMetaColumn: {
      alignItems: "center",
      marginRight: 8,
      marginTop: 4,
      minWidth: 20,
    },
    verseNumber: {
      fontFamily: "Syne-Bold",
      fontSize: 11,
      color: "#FF6B35",
    },
    verseText: { color: c.text, flex: 1 },
    verseActions: {
      width: "100%",
      marginTop: 12,
      paddingTop: 12,
      borderTopWidth: 1,
      borderTopColor: c.border,
    },
    colorRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      marginBottom: 14,
      paddingHorizontal: 4,
    },
    colorDot: { width: 28, height: 28, borderRadius: 14 },
    colorDotSelected: { borderWidth: 2, borderColor: "#fff" },
    clearHighlightBtn: { padding: 4, marginLeft: 4 },
    actionRow: {
      flexDirection: "row",
      justifyContent: "space-around",
      alignItems: "center",
      paddingTop: 4,
    },
    actionBtn: { alignItems: "center", gap: 4 },
    actionIconBox: {
      width: 36,
      height: 36,
      borderRadius: 10,
      justifyContent: "center",
      alignItems: "center",
      borderWidth: 1,
      borderColor: c.border,
    },
    actionLabel: { fontFamily: "DMSans-Medium", fontSize: 11, color: c.muted },
    toast: {
      position: "absolute",
      bottom: 100,
      alignSelf: "center",
      backgroundColor: c.surface,
      paddingHorizontal: 20,
      paddingVertical: 10,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: c.border,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.2,
      shadowRadius: 6,
      elevation: 4,
    },
    toastText: { fontFamily: "DMSans-Medium", fontSize: 13, color: c.text },
    modalOverlay: { flex: 1, justifyContent: "flex-end", backgroundColor: "#000000aa" },
    modalCard: {
      backgroundColor: c.surface,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      padding: 24,
      paddingBottom: 40,
    },
    modalTitle: { fontFamily: "Syne-Bold", fontSize: 20, color: c.text, marginBottom: 12 },
    modalVerse: {
      fontFamily: "Lora-Regular",
      fontSize: 14,
      color: c.muted,
      marginBottom: 16,
      lineHeight: 22,
    },
    noteInput: {
      backgroundColor: c.background,
      borderRadius: 12,
      padding: 16,
      fontFamily: "DMSans-Regular",
      fontSize: 15,
      color: c.text,
      minHeight: 120,
      textAlignVertical: "top",
      marginBottom: 16,
      borderWidth: 1,
      borderColor: c.border,
    },
    modalActions: { flexDirection: "row", gap: 12 },
    modalCancel: {
      flex: 1,
      padding: 14,
      borderRadius: 12,
      backgroundColor: c.background,
      alignItems: "center",
      borderWidth: 1,
      borderColor: c.border,
    },
    modalCancelText: { fontFamily: "DMSans-Medium", fontSize: 14, color: c.muted },
    modalSave: {
      flex: 1,
      padding: 14,
      borderRadius: 12,
      backgroundColor: "#FF6B35",
      alignItems: "center",
    },
    modalSaveText: { fontFamily: "Syne-Bold", fontSize: 14, color: "#fff" },

    // Typography Appearance Sheet
    typographySheet: {
      backgroundColor: c.surface,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      padding: 22,
      paddingBottom: 36,
      borderTopWidth: 1,
      borderTopColor: c.border,
    },
    appearanceSheet: { maxHeight: "90%" },
    sheetHandle: {
      width: 38,
      height: 4,
      borderRadius: 2,
      backgroundColor: c.border,
      alignSelf: "center",
      marginBottom: 16,
    },
    sheetHeaderRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 18,
    },
    sheetTitle: {
      fontFamily: "Syne-Bold",
      fontSize: 18,
      color: c.text,
    },
    sheetCloseBtn: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: c.background,
      justifyContent: "center",
      alignItems: "center",
      borderWidth: 1,
      borderColor: c.border,
    },
    settingSectionLabel: {
      fontFamily: "DMSans-Medium",
      fontSize: 11,
      color: c.muted,
      letterSpacing: 1,
      marginTop: 14,
      marginBottom: 10,
    },
    fontGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      gap: 8,
    },
    fontOptionCard: {
      width: "48%",
      backgroundColor: c.background,
      borderRadius: 12,
      padding: 10,
      alignItems: "center",
      borderWidth: 1.5,
      borderColor: c.border,
    },
    fontOptionCardSelected: {
      borderColor: "#FF6B35",
      backgroundColor: "#FF6B3512",
    },
    fontOptionPreview: {
      fontSize: 22,
      color: c.text,
      marginBottom: 4,
    },
    fontOptionName: {
      fontFamily: "DMSans-Medium",
      fontSize: 12,
      color: c.text,
      textAlign: "center",
    },
    fontOptionCategory: {
      fontFamily: "DMSans-Regular",
      fontSize: 9.5,
      color: c.muted,
      marginTop: 2,
      textAlign: "center",
    },
    sizeControlRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      backgroundColor: c.background,
      borderRadius: 14,
      padding: 6,
      borderWidth: 1,
      borderColor: c.border,
    },
    sizeStepBtn: {
      flex: 1,
      paddingVertical: 10,
      borderRadius: 10,
      backgroundColor: c.surface,
      alignItems: "center",
      borderWidth: 1,
      borderColor: c.border,
    },
    sizeStepBtnDisabled: {
      opacity: 0.4,
    },
    sizeStepBtnLabel: {
      fontFamily: "Syne-Bold",
      fontSize: 15,
      color: "#FF6B35",
    },
    sizeDisplayBox: {
      paddingHorizontal: 16,
      alignItems: "center",
    },
    sizeDisplayText: {
      fontFamily: "Syne-Bold",
      fontSize: 16,
      color: c.text,
    },
    segmentRow: {
      flexDirection: "row",
      backgroundColor: c.background,
      borderRadius: 12,
      padding: 4,
      gap: 4,
      borderWidth: 1,
      borderColor: c.border,
    },
    segmentBtn: {
      flex: 1,
      paddingVertical: 9,
      borderRadius: 8,
      alignItems: "center",
    },
    segmentBtnActive: {
      backgroundColor: c.surface,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.15,
      shadowRadius: 3,
      elevation: 2,
    },
    segmentBtnText: {
      fontFamily: "DMSans-Medium",
      fontSize: 12,
      color: c.muted,
    },
    segmentBtnTextActive: {
      color: "#FF6B35",
      fontFamily: "Syne-Bold",
    },
    toggleRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginTop: 18,
      paddingTop: 16,
      borderTopWidth: 1,
      borderTopColor: c.border,
    },
    toggleTitle: {
      fontFamily: "Syne-Bold",
      fontSize: 14,
      color: c.text,
    },
    toggleSub: {
      fontFamily: "DMSans-Regular",
      fontSize: 11.5,
      color: c.muted,
      marginTop: 2,
    },
    togglePill: {
      width: 48,
      height: 28,
      borderRadius: 14,
      backgroundColor: c.border,
      padding: 2,
      justifyContent: "center",
    },
    togglePillActive: {
      backgroundColor: "#FF6B35",
    },
    toggleCircle: {
      width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: "#fff",
    },
    toggleCircleActive: {
      transform: [{ translateX: 20 }],
    },

    chapterNav: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingHorizontal: 24,
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderBottomColor: c.border,
    },
    navBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingVertical: 6,
      paddingHorizontal: 12,
      backgroundColor: c.surface,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: c.border,
    },
    navBtnDisabled: { opacity: 0.4 },
    navBtnText: { fontFamily: "DMSans-Medium", fontSize: 13, color: "#FF6B35" },
    chapterIndicator: { fontFamily: "Syne-Bold", fontSize: 14, color: c.muted },
    planCompanionBar: {
      position: "absolute",
      bottom: 20,
      left: 16,
      right: 16,
      backgroundColor: c.surface,
      borderRadius: 16,
      paddingHorizontal: 16,
      paddingVertical: 12,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      borderWidth: 1,
      borderColor: "#FF6B3555",
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.25,
      shadowRadius: 10,
      elevation: 6,
      gap: 12,
    },
    planCompanionSub: { fontFamily: "DMSans-Medium", fontSize: 11, color: "#FF6B35", letterSpacing: 0.5 },
    planCompanionTitle: { fontFamily: "Syne-Bold", fontSize: 15, color: c.text, marginTop: 2 },
    planCompanionBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      backgroundColor: "#FF6B35",
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 12,
    },
    planCompanionBtnDone: {
      backgroundColor: "#06D6A0",
    },
    planCompanionBtnText: { fontFamily: "Syne-Bold", fontSize: 13, color: "#fff" },

    // Translation Selector Sheet
    translationSheetSub: {
      fontFamily: "DMSans-Regular",
      fontSize: 12.5,
      color: c.muted,
      marginTop: 2,
    },
    translationList: {
      gap: 10,
      marginTop: 10,
    },
    translationCard: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      backgroundColor: c.background,
      borderRadius: 14,
      padding: 14,
      borderWidth: 1.5,
      borderColor: c.border,
    },
    translationCardSelected: {
      borderColor: "#FF6B35",
      backgroundColor: "#FF6B3510",
    },
    translationCardLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      flex: 1,
      marginRight: 10,
    },
    translationBadgeIcon: {
      width: 44,
      height: 44,
      borderRadius: 12,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.border,
      justifyContent: "center",
      alignItems: "center",
    },
    translationBadgeIconSelected: {
      borderColor: "#FF6B3588",
      backgroundColor: "#FF6B3522",
    },
    translationBadgeCode: {
      fontFamily: "Syne-Bold",
      fontSize: 13,
      color: c.text,
    },
    translationBadgeCodeSelected: {
      color: "#FF6B35",
    },
    translationNameRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      marginBottom: 2,
    },
    translationFullName: {
      fontFamily: "Syne-Bold",
      fontSize: 14,
      color: c.text,
    },
    translationYear: {
      fontFamily: "DMSans-Regular",
      fontSize: 11,
      color: c.muted,
    },
    translationDesc: {
      fontFamily: "DMSans-Regular",
      fontSize: 11.5,
      color: c.muted,
      lineHeight: 16,
    },
    translationRadio: {
      marginLeft: 4,
    },
  });
}
