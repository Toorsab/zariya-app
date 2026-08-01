import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ScrollView, KeyboardAvoidingView, Platform, StyleSheet, Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useAuth } from '../../context';
import { supabase } from '../../lib/supabase';
import { handleSupabaseError, logSupabaseError, getUserFriendlyMessage } from '../../utils/errors';
import { fetchPlatformSettings } from '../../lib/settings';
import { compressWithPreset } from '../../utils/imageCompression';
import { colors } from '../../theme/tokens';
import { ErrorState } from '../../components/ui';
import OfflineBanner from '../../components/OfflineBanner';
import { useScreenTracking } from '../../hooks/useScreenTracking';

import ProfileHero from '../../components/worker/ProfileHero';
import ProfileInfoCard from '../../components/worker/ProfileInfoCard';
import WorkingHoursCard from '../../components/worker/WorkingHoursCard';
import ReviewsCard from '../../components/worker/ReviewsCard';
import AccountInfoCard from '../../components/worker/AccountInfoCard';
import SecurityCard from '../../components/worker/SecurityCard';
import SupportCard from '../../components/worker/SupportCard';
import ProfileEditModal from '../../components/worker/ProfileEditModal';
import { useToast } from '../../context/ToastContext';

export default function WorkerProfileScreen({ navigation }) {
  const { profile, signOut, fetchProfile } = useAuth();
  const { showToast } = useToast();
  const { reportLoaded } = useScreenTracking('Profile', { role: 'worker' });
  // BUG FIX (Sentry-reported crash): loadReviews/loadJobsDone/loadProfileData
  // are fired on mount and can still be in flight when the user taps Sign
  // Out — signOut() clears user/profile synchronously, which unmounts this
  // screen (navigation switches to AuthStack) before those fetches resolve.
  // Guarding every post-await setState with this ref, same pattern as
  // ChatScreen.js's isMountedRef fix earlier this session.
  const isMountedRef = useRef(true);
  useEffect(() => {
    return () => { isMountedRef.current = false; };
  }, []);

  // Profile data state
  const [skills, setSkills]     = useState([]);
  const [courses, setCourses]   = useState([]);
  const [bio, setBio]           = useState('');
  const [experience, setExperience] = useState('');
  const [workingHours, setWorkingHours] = useState({ morning: true, afternoon: true, evening: false });
  const [profileDataError, setProfileDataError] = useState(null);

  // UI state
  const [photoUploading, setPhotoUploading] = useState(false);
  const [togglingHours, setTogglingHours]   = useState(false);
  const [reviews, setReviews]               = useState([]);
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [reviewsError, setReviewsError]     = useState(false);
  const [showAllReviews, setShowAllReviews] = useState(false);
  const [jobsDone, setJobsDone]             = useState(0);
  const [whatsappNumber, setWhatsappNumber] = useState('923706325098');

  // Password state
  const [showPasswordSection, setShowPasswordSection] = useState(false);
  const [newPass, setNewPass]   = useState('');
  const [newPass2, setNewPass2] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading]   = useState(false);

  // ── Combined Profile Edit Modal ──────────────────────────────────────────
  const [showProfileModal, setShowProfileModal] = useState(false);
  // Local draft state inside modal — committed to DB only on Save
  const [draftBio, setDraftBio]       = useState('');
  const [draftSkills, setDraftSkills] = useState([]);
  const [draftNewSkill, setDraftNewSkill] = useState('');
  const [draftCourses, setDraftCourses]   = useState([]);
  const [draftNewCourse, setDraftNewCourse]   = useState('');
  const [draftNewCourseOrg, setDraftNewCourseOrg] = useState('');
  const [saving, setSaving] = useState(false);

  const loadProfileData = useCallback(async () => {
    const { data, error } = await supabase
      .from('profiles')
      .select('bio, experience, skills, courses, working_hours, profile_photo_url')
      .eq('id', profile.id)
      .single();
    if (!isMountedRef.current) return;
    // UX FIX: this was Alert-only with no retry path — if it failed, bio/
    // skills/courses stayed blank forever with no way to try again short of
    // leaving the screen. Now surfaced inline (see ErrorState below) instead.
    if (logSupabaseError(error, 'Profile data load karte waqt')) {
      setProfileDataError('Profile ki tafseel load nahi ho saki.');
      return;
    }
    setProfileDataError(null);
    if (data) {
      setSkills(data.skills || []);
      setCourses(data.courses || []);
      setBio(data.bio || '');
      setExperience(data.experience || '');
      setWorkingHours(data.working_hours || { morning: true, afternoon: true, evening: false });
    }
  }, [profile.id]);

  const loadReviews = useCallback(async () => {
    setReviewsLoading(true);
    const { data, error } = await supabase
      .from('bookings')
      .select('rating, rating_comment, rated_at')
      .eq('worker_id', profile.id)
      .not('rating', 'is', null)
      .order('rated_at', { ascending: false })
      .limit(5);
    if (!isMountedRef.current) return;
    setReviewsLoading(false);
    // UX FIX: was Alert-only, and a failure looked identical to "no reviews
    // yet" — a silent failure. Now distinguished with its own error state.
    if (logSupabaseError(error, 'Reviews load karte waqt')) {
      setReviewsError(true);
      return;
    }
    setReviewsError(false);
    setReviews(data || []);
  }, [profile.id]);

  const loadJobsDone = useCallback(async () => {
    const { count, error } = await supabase
      .from('bookings')
      .select('id', { count: 'exact', head: true })
      .eq('worker_id', profile.id)
      .eq('status', 'completed');
    if (!isMountedRef.current) return;
    if (!error && count !== null) setJobsDone(count);
  }, [profile.id]);

  useEffect(() => {
    loadProfileData();
    loadReviews();
    loadJobsDone();
    fetchPlatformSettings()
      .then(s => { if (isMountedRef.current && s.support_whatsapp) setWhatsappNumber(s.support_whatsapp); })
      .catch(() => {});
  }, [loadProfileData, loadReviews, loadJobsDone]);


  // ── Open profile edit modal with current values ──────────────────────────
  const openProfileModal = () => {
    setDraftBio(bio);
    setDraftSkills([...skills]);
    setDraftCourses([...courses]);
    setDraftNewSkill('');
    setDraftNewCourse('');
    setDraftNewCourseOrg('');
    setShowProfileModal(true);
  };

  // Add skill to draft list (not saved yet)
  const draftAddSkill = () => {
    if (!draftNewSkill.trim()) return;
    setDraftSkills(prev => [...prev, draftNewSkill.trim()]);
    setDraftNewSkill('');
  };

  const draftRemoveSkill = (idx) => {
    setDraftSkills(prev => prev.filter((_, i) => i !== idx));
  };

  // Add course to draft list (not saved yet)
  const draftAddCourse = () => {
    if (!draftNewCourse.trim()) return;
    setDraftCourses(prev => [...prev, { name: draftNewCourse.trim(), org: draftNewCourseOrg.trim() }]);
    setDraftNewCourse('');
    setDraftNewCourseOrg('');
  };

  const draftRemoveCourse = (idx) => {
    setDraftCourses(prev => prev.filter((_, i) => i !== idx));
  };

  // Save everything in one DB call
  const saveProfileModal = async () => {
    setSaving(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          bio: draftBio,
          skills: draftSkills,
          courses: draftCourses,
        })
        .eq('id', profile.id);
      if (error) throw error;

      // Commit to local state
      setBio(draftBio);
      setSkills(draftSkills);
      setCourses(draftCourses);
      setShowProfileModal(false);
    } catch (e) {
      handleSupabaseError({ message: e?.message }, 'Profile save karte waqt');
    } finally {
      setSaving(false);
    }
  };

  // ── Password ─────────────────────────────────────────────────────────────
  const changePassword = async () => {
    if (!newPass || !newPass2) { Alert.alert('Error', 'Dono fields bharen'); return; }
    if (newPass.length < 8) { Alert.alert('Error', 'Password min 8 characters'); return; }
    if (newPass !== newPass2) { Alert.alert('Error', 'Passwords match nahi'); return; }
    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPass });
      if (error) throw error;
      showToast('Password update ho gaya!', 'success');
      setNewPass(''); setNewPass2('');
      setShowPasswordSection(false);
    } catch (e) {
      Alert.alert('Error', getUserFriendlyMessage(e));
    } finally {
      setLoading(false);
    }
  };

  // ── Working Hours ─────────────────────────────────────────────────────────
  const toggleWorkingHour = async (key) => {
    const previousHours = workingHours;
    const newVal = { ...workingHours, [key]: !workingHours[key] };
    setWorkingHours(newVal);
    setTogglingHours(true);
    const { error } = await supabase
      .from('profiles')
      .update({ working_hours: newVal })
      .eq('id', profile.id);
    setTogglingHours(false);
    if (error) {
      setWorkingHours(previousHours);
      handleSupabaseError(error, 'Working hours save karte waqt');
    }
  };

  // ── Profile Photo ─────────────────────────────────────────────────────────
  const changeProfilePhoto = () => {
    Alert.alert('Profile Photo', 'Photo kaise lagayen?', [
      { text: '📷 Camera', onPress: () => pickAndUploadProfilePhoto('camera') },
      { text: '🖼️ Gallery', onPress: () => pickAndUploadProfilePhoto('gallery') },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const pickAndUploadProfilePhoto = async (source) => {
    let result;
    if (source === 'camera') {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) { Alert.alert('Camera Permission', 'Camera ki ijazat zaroori hai.'); return; }
      result = await ImagePicker.launchCameraAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, allowsEditing: true, aspect: [1, 1], quality: 0.7 });
    } else {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) { Alert.alert('Gallery Permission', 'Gallery ki ijazat zaroori hai.'); return; }
      result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, allowsEditing: true, aspect: [1, 1], quality: 0.7 });
    }
    if (result.canceled || !result.assets?.length) return;
    const uri = result.assets[0].uri;
    setPhotoUploading(true);
    try {
      // Compress before upload
      const { uri: compressedUri } = await compressWithPreset(uri, 'profilePhoto');
      const response = await fetch(compressedUri);
      const arrayBuffer = await response.arrayBuffer();
      const path = `${profile.id}/profile.jpg`;
      const { error: uploadError } = await supabase.storage
        .from('worker-photos')
        .upload(path, arrayBuffer, { contentType: 'image/jpeg', upsert: true });
      if (uploadError) throw uploadError;
      const { data: urlData } = supabase.storage.from('worker-photos').getPublicUrl(path);
      const publicUrl = urlData?.publicUrl || null;
      const { error: updateError } = await supabase.from('profiles').update({ profile_photo_url: publicUrl }).eq('id', profile.id);
      if (updateError) throw updateError;
      await fetchProfile(profile.id);
    } catch (e) {
      handleSupabaseError({ message: e?.message }, 'Profile photo upload karte waqt');
    } finally {
      setPhotoUploading(false);
    }
  };

  const avgRating = reviews.length > 0
    ? (reviews.reduce((s, r) => s + (r.rating || 0), 0) / reviews.length).toFixed(1)
    : null;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView style={styles.container} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>
        <OfflineBanner />
        <ProfileHero
          profile={profile}
          jobsDone={jobsDone}
          avgRating={avgRating}
          photoUploading={photoUploading}
          onChangePhoto={changeProfilePhoto}
          onVerifyPress={() => navigation.navigate('Verification')}
        />

        {profileDataError ? (
          <ErrorState fullScreen={false} message={profileDataError} onRetry={loadProfileData} />
        ) : (
          <ProfileInfoCard
            bio={bio}
            skills={skills}
            courses={courses}
            onEditPress={openProfileModal}
          />
        )}

        <WorkingHoursCard
          workingHours={workingHours}
          togglingHours={togglingHours}
          onToggle={toggleWorkingHour}
        />

        <ReviewsCard
          reviews={reviews}
          reviewsLoading={reviewsLoading}
          reviewsError={reviewsError}
          onRetry={loadReviews}
          avgRating={avgRating}
          showAllReviews={showAllReviews}
          onToggleShowAll={() => setShowAllReviews(v => !v)}
        />

        <AccountInfoCard profile={profile} experience={experience} />

        <SecurityCard
          showPasswordSection={showPasswordSection}
          onTogglePasswordSection={() => setShowPasswordSection(v => !v)}
          newPass={newPass}
          setNewPass={setNewPass}
          newPass2={newPass2}
          setNewPass2={setNewPass2}
          showPass={showPass}
          setShowPass={setShowPass}
          loading={loading}
          onChangePassword={changePassword}
          onCancelPassword={() => { setShowPasswordSection(false); setNewPass(''); setNewPass2(''); }}
          onSignOut={signOut}
        />

        <SupportCard whatsappNumber={whatsappNumber} />

        <ProfileEditModal
          visible={showProfileModal}
          onClose={() => setShowProfileModal(false)}
          draftBio={draftBio}
          setDraftBio={setDraftBio}
          draftSkills={draftSkills}
          draftNewSkill={draftNewSkill}
          setDraftNewSkill={setDraftNewSkill}
          onAddSkill={draftAddSkill}
          onRemoveSkill={draftRemoveSkill}
          draftCourses={draftCourses}
          draftNewCourse={draftNewCourse}
          setDraftNewCourse={setDraftNewCourse}
          draftNewCourseOrg={draftNewCourseOrg}
          setDraftNewCourseOrg={setDraftNewCourseOrg}
          onAddCourse={draftAddCourse}
          onRemoveCourse={draftRemoveCourse}
          saving={saving}
          onSave={saveProfileModal}
        />

      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface.darkBg },
});
