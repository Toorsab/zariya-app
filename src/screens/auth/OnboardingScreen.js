import React, { useRef, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  ScrollView, Dimensions, SafeAreaView
} from 'react-native';

const { width } = Dimensions.get('window');

const SLIDES = [
  {
    key: 'intro',
    icon: '⚡',
    iconBg: '#FEF3DC',
    title: 'Zariya mein\nKhush Aamdeed!',
    body: 'Ghar baithe skilled karigar book karein — bijli, plumber, AC aur zyada. Fast, safe, aur affordable.',
  },
  {
    key: 'how',
    icon: null, // steps slide
    title: 'Kaise Kaam Karta Hai?',
    body: null,
    steps: [
      { num: '1', icon: '🔧', text: 'Service choose karein' },
      { num: '2', icon: '👷', text: 'Karigar select karein' },
      { num: '3', icon: '✅', text: 'Kaam complete — payment karein' },
    ],
  },
  {
    key: 'ready',
    icon: '🚀',
    iconBg: '#DCFCE7',
    title: 'Shuru Karein!',
    body: 'Aapka account tayar hai. Pehli booking karein aur ghar baithe karigar bulayein.',
  },
];

export default function OnboardingScreen({ onDone }) {
  const scrollRef = useRef(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const goNext = () => {
    if (activeIndex < SLIDES.length - 1) {
      const next = activeIndex + 1;
      scrollRef.current?.scrollTo({ x: next * width, animated: true });
      setActiveIndex(next);
    } else {
      onDone();
    }
  };

  const onScroll = (e) => {
    const idx = Math.round(e.nativeEvent.contentOffset.x / width);
    setActiveIndex(idx);
  };

  const isLast = activeIndex === SLIDES.length - 1;

  return (
    <SafeAreaView style={styles.container}>
      {/* Skip */}
      <TouchableOpacity style={styles.skipBtn} onPress={onDone}>
        <Text style={styles.skipText}>Skip</Text>
      </TouchableOpacity>

      {/* Slides */}
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScroll}
        scrollEventThrottle={16}
        style={styles.slidesScroll}>
        {SLIDES.map((slide) => (
          <View key={slide.key} style={styles.slide}>
            {slide.icon ? (
              <View style={[styles.iconWrap, { backgroundColor: slide.iconBg }]}>
                <Text style={styles.iconText}>{slide.icon}</Text>
              </View>
            ) : (
              <View style={styles.iconSpacer} />
            )}
            <Text style={styles.slideTitle}>{slide.title}</Text>
            {slide.body && (
              <Text style={styles.slideBody}>{slide.body}</Text>
            )}
            {slide.steps && (
              <View style={styles.stepsWrap}>
                {slide.steps.map((step) => (
                  <View key={step.num} style={styles.stepRow}>
                    <View style={styles.stepNum}>
                      <Text style={styles.stepNumText}>{step.num}</Text>
                    </View>
                    <Text style={styles.stepIcon}>{step.icon}</Text>
                    <Text style={styles.stepText}>{step.text}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        ))}
      </ScrollView>

      {/* Bottom nav */}
      <View style={styles.bottomNav}>
        {/* Dot indicators */}
        <View style={styles.dotsRow}>
          {SLIDES.map((_, i) => (
            <View
              key={i}
              style={[styles.dot, i === activeIndex && styles.dotActive]}
            />
          ))}
        </View>

        {/* Next / Done button */}
        <TouchableOpacity style={styles.nextBtn} onPress={goNext}>
          <Text style={styles.nextBtnText}>
            {isLast ? 'Shuru Karein →' : 'Aage →'}
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1C1C2E' },

  skipBtn: {
    position: 'absolute', top: 55, right: 20, zIndex: 10,
    paddingHorizontal: 14, paddingVertical: 7,
    backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 20,
  },
  skipText: { color: 'rgba(255,255,255,0.6)', fontSize: 13, fontWeight: '600' },

  slidesScroll: { flex: 1 },

  slide: {
    width,
    flex: 1,
    paddingHorizontal: 36,
    paddingTop: 100,
    alignItems: 'center',
  },

  iconSpacer: { height: 142 },
  iconWrap: {
    width: 110, height: 110, borderRadius: 32,
    alignItems: 'center', justifyContent: 'center',
    marginBottom: 32,
  },
  iconText: { fontSize: 56 },

  slideTitle: {
    fontSize: 30, fontWeight: '800', color: '#fff',
    textAlign: 'center', lineHeight: 38, marginBottom: 16,
  },
  slideBody: {
    fontSize: 15, color: 'rgba(255,255,255,0.55)',
    textAlign: 'center', lineHeight: 24,
  },

  stepsWrap: { width: '100%', marginTop: 16, gap: 16 },
  stepRow: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)',
  },
  stepNum: {
    width: 30, height: 30, borderRadius: 15,
    backgroundColor: '#F5A623',
    alignItems: 'center', justifyContent: 'center',
  },
  stepNumText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  stepIcon: { fontSize: 22 },
  stepText: { flex: 1, fontSize: 15, color: '#fff', fontWeight: '600' },

  bottomNav: {
    paddingHorizontal: 28, paddingBottom: 40, paddingTop: 16,
    alignItems: 'center', gap: 20,
  },

  dotsRow: { flexDirection: 'row', gap: 8 },
  dot: {
    width: 8, height: 8, borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  dotActive: {
    width: 24, backgroundColor: '#F5A623',
  },

  nextBtn: {
    width: '100%', backgroundColor: '#F5A623',
    borderRadius: 16, paddingVertical: 16,
    alignItems: 'center',
  },
  nextBtnText: { color: '#fff', fontWeight: '800', fontSize: 17 },
});
