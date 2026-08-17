import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import * as Sentry from '@sentry/react-native';
import { logSupabaseError } from '../utils/errors';
import { goBack } from '../navigation/navigationRef';
import Icon from './ui/Icon';
import { spacing, radii } from '../theme/tokens';
import { ThemeContext } from '../theme/ThemeContext';

export default class ErrorBoundary extends React.Component {
  // Class components can't use the useTheme() hook, so this reads the raw
  // ThemeContext directly via `this.context` (React's built-in pattern for
  // class components) instead.
  static contextType = ThemeContext;

  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, errorMessage: error?.message || 'Unknown error' };
  }

  componentDidCatch(error, info) {
    // Log to our existing error utility
    logSupabaseError(
      { message: `${error?.message} | ${info?.componentStack?.slice(0, 200)}` },
      'ErrorBoundary caught'
    );
    // Also report to Sentry so React render crashes are visible remotely,
    // not just in local device logs.
    Sentry.captureException(error, { extra: { componentStack: info?.componentStack } });
  }

  handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  handleGoBack = () => {
    goBack();
    // Clear hasError too — if goBack succeeded this boundary's screen is
    // gone anyway; if there was nowhere to go back to (e.g. this is the
    // very first screen), this at least lets a retry re-render instead of
    // staying stuck on the fallback forever.
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    const { colors } = this.context;
    const styles = createStyles(colors);
    if (this.state.hasError) {
      // RELIABILITY: when used to wrap a single screen (screenLevel prop),
      // also offer a "go back" option — a crash caused by bad route params
      // rather than a transient glitch would just re-crash on "Dobara Try
      // Karein" alone, leaving the user stuck with no way out of that screen.
      return (
        <View style={styles.container}>
          <Icon name="alert-triangle" size="xl" color="muted" style={styles.icon} />
          <Text style={styles.title}>Something Went Wrong</Text>
          <Text style={styles.desc}>
            {this.props.screenLevel
              ? 'An unexpected error occurred on this screen. Please try again or go back.'
              : 'An unexpected error occurred in the app. Please try again.'}
          </Text>
          <TouchableOpacity style={styles.btn} onPress={this.handleReset}>
            <Text style={styles.btnText}>Try Again</Text>
          </TouchableOpacity>
          {this.props.screenLevel && (
            <TouchableOpacity style={styles.secondaryBtn} onPress={this.handleGoBack}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Icon name="chevron-left" size="sm" color="secondary" />
                <Text style={styles.secondaryBtnText}> Go Back</Text>
              </View>
            </TouchableOpacity>
          )}
        </View>
      );
    }
    return this.props.children;
  }
}

// Wraps an individual screen component in its own ErrorBoundary, so a render
// crash on ONE screen shows that screen's fallback UI instead of unmounting
// the entire app (losing navigation state, an active call, an in-progress
// chat draft, etc. — everything the single app-level boundary in App.js
// would otherwise wipe). Call this once per screen at module scope (not
// inline inside a navigator's render) so the wrapped component's identity
// stays stable across re-renders and the screen isn't remounted every time
// its parent navigator re-renders.
export function withErrorBoundary(ScreenComponent) {
  function ScreenWithErrorBoundary(props) {
    return (
      <ErrorBoundary screenLevel>
        <ScreenComponent {...props} />
      </ErrorBoundary>
    );
  }
  ScreenWithErrorBoundary.displayName =
    `WithErrorBoundary(${ScreenComponent.displayName || ScreenComponent.name || 'Screen'})`;
  return ScreenWithErrorBoundary;
}

const createStyles = (colors) => StyleSheet.create({
  container: {
    flex: 1, backgroundColor: colors.surface.background,
    alignItems: 'center', justifyContent: 'center', padding: spacing.xxxl,
  },
  icon: { marginBottom: spacing.lg },
  title: { fontSize: 20, fontWeight: '800', color: colors.text.primary, marginBottom: spacing.md, textAlign: 'center' },
  desc: { fontSize: 14, color: colors.text.secondary, textAlign: 'center', lineHeight: 22, marginBottom: spacing.xxxl - 4 },
  btn: { backgroundColor: colors.brand.default, borderRadius: radii.lg, paddingVertical: spacing.lg, paddingHorizontal: spacing.xxxl },
  btnText: { color: colors.text.inverse, fontWeight: '700', fontSize: 15 },
  secondaryBtn: { marginTop: spacing.md, paddingVertical: spacing.sm, paddingHorizontal: spacing.xxxl },
  secondaryBtnText: { color: colors.text.secondary, fontWeight: '600', fontSize: 14 },
});
