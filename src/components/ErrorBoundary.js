import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { logSupabaseError } from '../utils/errors';

export default class ErrorBoundary extends React.Component {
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
  }

  handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.container}>
          <Text style={styles.icon}>⚠️</Text>
          <Text style={styles.title}>Kuch Masla Ho Gaya</Text>
          <Text style={styles.desc}>
            App mein ek unexpected error aaya. Dobara try karein.
          </Text>
          <TouchableOpacity style={styles.btn} onPress={this.handleReset}>
            <Text style={styles.btnText}>Dobara Try Karein</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1, backgroundColor: '#F7F6F2',
    alignItems: 'center', justifyContent: 'center', padding: 32,
  },
  icon: { fontSize: 56, marginBottom: 16 },
  title: { fontSize: 20, fontWeight: '800', color: '#1C1C2E', marginBottom: 10, textAlign: 'center' },
  desc: { fontSize: 14, color: '#6B6980', textAlign: 'center', lineHeight: 22, marginBottom: 28 },
  btn: { backgroundColor: '#F5A623', borderRadius: 14, paddingVertical: 14, paddingHorizontal: 32 },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
});
