import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ScrollView, KeyboardAvoidingView, Platform, StyleSheet, Alert, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useAuth } from '../../context';
import { supabase } from '../../lib/supabase';
import { handleSupabaseError, logSupabaseError, getUserFriendlyMessage } from '../../utils/errors';
import { fetchPlatformSettings } from '../../lib/settings';
import { compressWithPreset, MAX_UPLOAD_BYTES } from '../../utils/imageCompression';
import { isValidLocalPhone, toE164 } from '../../utils/phone';
import { colors } from '../../theme/tokens';
import { ErrorState } from '../../components/ui';
import OfflineBanner from '../../components/OfflineBanner';
import { useScreenTracking } from '../../hooks/useScreenTracking';

import ProfileHero from '../../components/worker/ProfileHero';
import ProfileVerificationRow from '../../components/worker/ProfileVerificationRow';
import ProfileInfoCard from '../../components/worker/ProfileInfoCard';
import WorkingHoursCard from '../../components/worker/WorkingHoursCard';
import ReviewsCard from '../../components/worker/ReviewsCard';
import SecurityCard from '../../components/worker/SecurityCard';
import SupportCard from '../../components/worker/SupportCard';
import AccountActionsCard from '../../components/AccountActionsCard';
import ProfileEditModal from '../../components/worker/ProfileEditModal';
import DeleteAccountModal from '../../components/DeleteAccountModal';
import { useToast } from '../../context/ToastContext';

export default function WorkerProfileScreen({ navigation, route }) {
  const { profile, signOut, deleteAccount, fetchProfile } = useAuth();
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
  const [whatsappNumber, setWhatsappNumber] = useState('923706325098');
  // Scroll target for the header's tappable rating summary — there's no
  // separate Reviews screen (see SupportCard's note on unwired flows), so
  // "open the reviews experience" means scroll straight to the Reviews
  // section that already lives on this screen and expand it.
  const scrollRef = useRef(null);
  const reviewsYRef = useRef(0);

  // Password state
  const [showPasswordSection, setShowPasswordSection] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [oldPass, setOldPass]   = useState('');
  const [newPass, setNewPass]   = useState('');
  const [newPass2, setNewPass2] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading]   = useState(false);

  // ── Combined Profile Edit Modal ──────────────────────────────────────────
  const [showProfileModal, setShowProfileModal] = useState(false);
  // Local draft state inside modal — committed to DB only on Save
  const [draftPhone, setDraftPhone] = useState('');
  const [phoneError, setPhoneError] = useState('');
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
      .select('bio, experience, skills, courses, working_hours')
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

  useEffect(() => {
    loadProfileData();
    loadReviews();
    fetchPlatformSettings()
      .then(s => { if (isMountedRef.current && s.support_whatsapp) setWhatsappNumber(s.support_whatsapp); })
      .catch(() => {});
  }, [loadProfileData, loadReviews]);

  // Landed here from PhoneReminderSheet (WorkerHomeScreen) — open the
  // edit modal straight away instead of making them find + tap "Profile
  // Edit Karein" themselves.
  useEffect(() => {
    if (route?.params?.openPhoneEdit) {
      openProfileModal();
      navigation.setParams({ openPhoneEdit: undefined });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route?.params?.openPhoneEdit]);


  // ── Open profile edit modal with current values ──────────────────────────
  const openProfileModal = () => {
    setDraftPhone(profile?.phone || '');
    setPhoneError('');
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
    const trimmedPhone = draftPhone.trim();
    // Phone is OPTIONAL — same reasoning as CustomerProfileScreen.js: only
    // validate format if the worker actually typed something, otherwise
    // bio/skills/courses edits would be blocked just because phone is
    // empty (always true right after Google/Facebook signup).
    if (trimmedPhone && !/^03\d{9}$/.test(trimmedPhone)) {
      setPhoneError('Phone 03 se shuru aur 11 digits ka ho');
      return;
    }
    setPhoneError('');
    setSaving(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          phone: trimmedPhone || null,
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
      await fetchProfile(profile.id); // refresh so the header/phone banner reflect the new number
    } catch (e) {
      handleSupabaseError({ message: e?.message }, 'Profile save karte waqt');
    } finally {
      setSaving(false);
    }
  };

  // ── Password ─────────────────────────────────────────────────────────────
  // SECURITY FIX (parity with CustomerProfileScreen): this previously called
  // updateUser({ password: newPass }) directly with no check that the caller
  // actually knows the current password — any valid session (e.g. an
  // unattended unlocked phone) could silently change it, locking the real
  // worker out. Now re-authenticates against the current password first,
  // same pattern already used on the customer side — but keyed off phone
  // rather than email: workers log in via phone+password (LoginScreen is
  // phone-only), and a real chunk of worker profiles have no email at all
  // (Google/Facebook-only workers who never added a phone are the
  // exception, so email is the fallback for those, not the primary path).
  const changePassword = async () => {
    if (!oldPass || !newPass || !newPass2) { Alert.alert('Error', 'Sab fields bharen'); return; }
    if (newPass.length < 8) { Alert.alert('Error', 'Password min 8 characters'); return; }
    if (newPass !== newPass2) { Alert.alert('Error', 'Passwords match nahi'); return; }
    setLoading(true);
    try {
      let reauthError = null;
      if (profile?.phone && isValidLocalPhone(profile.phone)) {
        ({ error: reauthError } = await supabase.auth.signInWithPassword({
          phone: toE164(profile.phone),
          password: oldPass,
        }));
      } else if (profile?.email) {
        ({ error: reauthError } = await supabase.auth.signInWithPassword({
          email: profile.email,
          password: oldPass,
        }));
      } else {
        Alert.alert('Error', 'Account verify nahi ho saka — phone ya email profile mein maujood nahi.');
        setLoading(false);
        return;
      }
      if (reauthError) {
        Alert.alert('Error', 'Purana password ghalat hai');
        setLoading(false);
        return;
      }

      const { error } = await supabase.auth.updateUser({ password: newPass });
      if (error) throw error;
      showToast('Password update ho gaya!', 'success');
      setOldPass(''); setNewPass(''); setNewPass2('');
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
      const compressed = await compressWithPreset(uri, 'profilePhoto');
      if (compressed.size > 0 && compressed.size > MAX_UPLOAD_BYTES) {
        Alert.alert('Tasveer bohat bari hai', 'Yeh tasveer compress karne ke baad bhi bohat bari hai. Kripya doosri tasveer try karein.');
        return;
      }
      const response = await fetch(compressed.uri);
      const arrayBuffer = await response.arrayBuffer();
      const path = `${profile.id}/profile.jpg`;
      const { error: uploadError } = await supabase.storage
        .from('worker-photos')
        .upload(path, arrayBuffer, { contentType: 'image/jpeg', upsert: true });
      if (uploadError) throw uploadError;
      // CACHE FIX: the public URL for this path never changes across
      // replacements, but expo-image (see components/ui/Image.tsx) caches
      // images by URL — so without a cache-busting query param, a worker's
      // freshly replaced photo could keep showing the old cached image
      // (to themselves and to customers viewing their profile) even though
      // storage and the DB both have the new file. Appending a version
      // param and persisting THAT full URL means every consumer of
      // profiles.profile_photo_url (worker's own profile, customer-facing
      // profile) always gets a fresh cache key — no per-screen cache hacks.
      const { data: urlData } = supabase.storage.from('worker-photos').getPublicUrl(path);
      const publicUrl = urlData?.publicUrl ? `${urlData.publicUrl}?v=${Date.now()}` : null;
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

  const scrollToReviews = () => {
    setShowAllReviews(true);
    scrollRef.current?.scrollTo({ y: Math.max(reviewsYRef.current - 12, 0), animated: true });
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        ref={scrollRef}
        style={styles.container}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 40 }}
      >
        <OfflineBanner />
        <ProfileHero
          profile={profile}
          avgRating={avgRating}
          reviewCount={reviews.length}
          photoUploading={photoUploading}
          onChangePhoto={changeProfilePhoto}
          onEditProfile={openProfileModal}
          onReviewsPress={scrollToReviews}
        />

        <ProfileVerificationRow
          status={profile?.verification_status}
          isVerified={profile?.is_verified}
          onPress={() => navigation.navigate('Verification')}
        />

        {profileDataError ? (
          <ErrorState fullScreen={false} message={profileDataError} onRetry={loadProfileData} />
        ) : (
          <ProfileInfoCard
            bio={bio}
            skills={skills}
            courses={courses}
            experience={experience}
          />
        )}

        <WorkingHoursCard
          workingHours={workingHours}
          togglingHours={togglingHours}
          onToggle={toggleWorkingHour}
        />

        <View onLayout={(e) => { reviewsYRef.current = e.nativeEvent.layout.y; }}>
          <ReviewsCard
            reviews={reviews}
            reviewsLoading={reviewsLoading}
            reviewsError={reviewsError}
            onRetry={loadReviews}
            avgRating={avgRating}
            showAllReviews={showAllReviews}
            onToggleShowAll={() => setShowAllReviews(v => !v)}
          />
        </View>

        <SecurityCard
          showPasswordSection={showPasswordSection}
          onTogglePasswordSection={() => setShowPasswordSection(v => !v)}
          oldPass={oldPass}
          setOldPass={setOldPass}
          newPass={newPass}
          setNewPass={setNewPass}
          newPass2={newPass2}
          setNewPass2={setNewPass2}
          showPass={showPass}
          setShowPass={setShowPass}
          loading={loading}
          onChangePassword={changePassword}
          onCancelPassword={() => { setShowPasswordSection(false); setOldPass(''); setNewPass(''); setNewPass2(''); }}
        />

        <SupportCard whatsappNumber={whatsappNumber} />

        <AccountActionsCard
          onSignOut={signOut}
          onDeleteAccount={() => setShowDeleteModal(true)}
        />

        <DeleteAccountModal
          visible={showDeleteModal}
          onClose={() => setShowDeleteModal(false)}
          onConfirm={deleteAccount}
        />

        <ProfileEditModal
          visible={showProfileModal}
          onClose={() => setShowProfileModal(false)}
          draftPhone={draftPhone}
          setDraftPhone={setDraftPhone}
          phoneError={phoneError}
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
