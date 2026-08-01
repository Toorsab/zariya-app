import React, { useRef, useState } from 'react';
import {
  View, StyleSheet, TouchableOpacity,
  ScrollView, Dimensions, SafeAreaView
} from 'react-native';
import { Text, Button } from '../../components/ui';
import { colors, spacing, radii } from '../../theme/tokens';
import { useTranslation } from '../../i18n';
import { useScreenTracking } from '../../hooks/useScreenTracking';

const { width } = Dimensions.get('window');

export default function OnboardingScreen({ onDone }) {
  const { t } = useTranslation();
  const { reportLoaded } = useScreenTracking('Onboarding');

  const SLIDES = [
    {
      key: 'intro',
      icon: '⚡',
      iconBg: colors.brand.light,
      title: t('onboarding.welcomeTitle'),
      body: t('onboarding.welcomeBody'),
    },
    {
      key: 'how',
      icon: null, // steps slide
      title: t('onboarding.howTitle'),
      body: null,
      steps: [
        { num: '1', icon: '🔧', text: t('onboarding.step1') },
        { num: '2', icon: '👷', text: t('onboarding.step2') },
        { num: '3', icon: '✅', text: t('onboarding.step3') },
      ],
    },
    {
      key: 'ready',
      icon: '🚀',
      iconBg: colors.semantic.successLight,
      title: t('onboarding.readyTitle'),
      body: t('onboarding.readyBody'),
    },
  ];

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
        <Text variant="label" style={{ color: 'rgba(255,255,255,0.6)' }}>{t('common.skip')}</Text>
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
            <Text variant="h1" style={styles.slideTitle}>{slide.title}</Text>
            {slide.body && (
              <Text variant="body" style={styles.slideBody}>{slide.body}</Text>
            )}
            {slide.steps && (
              <View style={styles.stepsWrap}>
                {slide.steps.map((step) => (
                  <View key={step.num} style={styles.stepRow}>
                    <View style={styles.stepNum}>
                      <Text style={styles.stepNumText}>{step.num}</Text>
                    </View>
                    <Text style={styles.stepIcon}>{step.icon}</Text>
                    <Text variant="bodyStrong" style={{ flex: 1, color: colors.text.inverse }}>{step.text}</Text>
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
        <Button onPress={goNext} size="lg">
          {isLast ? t('onboarding.startButton') : t('onboarding.nextButton')}
        </Button>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface.dark },

  skipBtn: {
    position: 'absolute', top: 55, right: spacing.xl, zIndex: 10,
    paddingHorizontal: spacing.md, paddingVertical: 7,
    backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: radii.pill,
  },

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
    marginBottom: spacing.xxxl,
  },
  iconText: { fontSize: 56 },

  slideTitle: {
    color: colors.text.inverse,
    textAlign: 'center', lineHeight: 38, marginBottom: spacing.lg, fontSize: 30,
  },
  slideBody: {
    color: 'rgba(255,255,255,0.55)',
    textAlign: 'center', lineHeight: 24,
  },

  stepsWrap: { width: '100%', marginTop: spacing.lg, gap: spacing.lg },
  stepRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.lg,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: radii.xl - 4, padding: spacing.lg,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)',
  },
  stepNum: {
    width: 30, height: 30, borderRadius: 15,
    backgroundColor: colors.brand.default,
    alignItems: 'center', justifyContent: 'center',
  },
  stepNumText: { color: colors.text.inverse, fontWeight: '800', fontSize: 14 },
  stepIcon: { fontSize: 22 },

  bottomNav: {
    paddingHorizontal: 28, paddingBottom: 40, paddingTop: spacing.lg,
    alignItems: 'center', gap: spacing.xl,
  },

  dotsRow: { flexDirection: 'row', gap: spacing.sm },
  dot: {
    width: 8, height: 8, borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  dotActive: {
    width: 24, backgroundColor: colors.brand.default,
  },
});
