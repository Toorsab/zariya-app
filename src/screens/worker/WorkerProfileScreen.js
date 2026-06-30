import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput,
  Alert, ScrollView, ActivityIndicator, Modal, Linking, Switch, Image,
  KeyboardAvoidingView, Platform
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabase';
import { handleSupabaseError } from '../../utils/errors';

const SERVICE_ICONS = { electrician: '⚡', plumber: '🔧', ac_technician: '❄️' };

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];

function formatMonthYear(dateStr) {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

function formatDayMonthYear(dateStr) {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`;
}

export default function WorkerProfileScreen({ navigation }) {
  const { profile, signOut, fetchProfile } = useAuth();
  const [newPass, setNewPass] = useState('');
  const [newPass2, setNewPass2] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [skills, setSkills] = useState([]);
  const [courses, setCourses] = useState([]);
  const [bio, setBio] = useState('');
  const [experience, setExperience] = useState('');
  const [editingBio, setEditingBio] = useState(false);
  const [showSkillModal, setShowSkillModal] = useState(false);
  const [showCourseModal, setShowCourseModal] = useState(false);
  const [newSkill, setNewSkill] = useState('');
  const [newCourse, setNewCourse] = useState('');
  const [newCourseOrg, setNewCourseOrg] = useState('');
  const [saving, setSaving] = useState(false);
  const [showPasswordSection, setShowPasswordSection] = useState(false);
  const [reviews, setReviews] = useState([]);
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [showAllReviews, setShowAllReviews] = useState(false);
  const [workingHours, setWorkingHours] = useState({ morning: true, afternoon: true, evening: false });
  const [togglingHours, setTogglingHours] = useState(false);
  const [photoUploading, setPhotoUploading] = useState(false);
  // completed jobs count for stat pill
  const [jobsDone, setJobsDone] = useState(0);

  useEffect(() => { loadProfileData(); loadReviews(); loadJobsDone(); }, []);

  const loadProfileData = async () => {
    const { data, error } = await supabase
      .from('profiles')
      .select('bio, experience, skills, courses, working_hours, profile_photo_url')
      .eq('id', profile.id)
      .single();
    if (handleSupabaseError(error, 'Profile data load karte waqt')) return;
    if (data) {
      setSkills(data.skills || []);
      setCourses(data.courses || []);
      setBio(data.bio || '');
      setExperience(data.experience || '');
      setWorkingHours(data.working_hours || { morning: true, afternoon: true, evening: false });
    }
  };

  const loadReviews = async () => {
    setReviewsLoading(true);
    const { data, error } = await supabase
      .from('bookings')
      .select('rating, rating_comment, rated_at')
      .eq('worker_id', profile.id)
      .not('rating', 'is', null)
      .order('rated_at', { ascending: false })
      .limit(5);
    setReviewsLoading(false);
    if (handleSupabaseError(error, 'Reviews load karte waqt')) return;
    setReviews(data || []);
  };

  const loadJobsDone = async () => {
    const { count, error } = await supabase
      .from('bookings')
      .select('id', { count: 'exact', head: true })
      .eq('worker_id', profile.id)
      .eq('status', 'completed');
    if (!error && count !== null) setJobsDone(count);
  };

  const saveBio = async () => {
    setSaving(true);
    const { error } = await supabase.from('profiles').update({ bio }).eq('id', profile.id);
    setEditingBio(false);
    setSaving(false);
    if (handleSupabaseError(error, 'Bio save karte waqt')) return;
    fetchProfile(profile.id);
  };

  const addSkill = async () => {
    if (!newSkill.trim()) return;
    const previousSkills = skills;
    const updated = [...skills, newSkill.trim()];
    setSkills(updated);
    setNewSkill('');
    setShowSkillModal(false);
    const { error } = await supabase.from('profiles').update({ skills: updated }).eq('id', profile.id);
    if (error) {
      setSkills(previousSkills);
      handleSupabaseError(error, 'Skill add karte waqt');
    }
  };

  const removeSkill = async (idx) => {
    const previousSkills = skills;
    const updated = skills.filter((_, i) => i !== idx);
    setSkills(updated);
    const { error } = await supabase.from('profiles').update({ skills: updated }).eq('id', profile.id);
    if (error) {
      setSkills(previousSkills);
      handleSupabaseError(error, 'Skill remove karte waqt');
    }
  };

  const addCourse = async () => {
    if (!newCourse.trim()) return;
    const previousCourses = courses;
    const updated = [...courses, { name: newCourse.trim(), org: newCourseOrg.trim() }];
    setCourses(updated);
    setNewCourse(''); setNewCourseOrg('');
    setShowCourseModal(false);
    const { error } = await supabase.from('profiles').update({ courses: updated }).eq('id', profile.id);
    if (error) {
      setCourses(previousCourses);
      handleSupabaseError(error, 'Course add karte waqt');
    }
  };

  const removeCourse = async (idx) => {
    const previousCourses = courses;
    const updated = courses.filter((_, i) => i !== idx);
    setCourses(updated);
    const { error } = await supabase.from('profiles').update({ courses: updated }).eq('id', profile.id);
    if (error) {
      setCourses(previousCourses);
      handleSupabaseError(error, 'Course remove karte waqt');
    }
  };

  const changePassword = async () => {
    if (!newPass || !newPass2) { Alert.alert('Error', 'Dono fields bharen'); return; }
    if (newPass.length < 6) { Alert.alert('Error', 'Password min 6 characters'); return; }
    if (newPass !== newPass2) { Alert.alert('Error', 'Passwords match nahi'); return; }
    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPass });
      if (error) throw error;
      Alert.alert('✅ Ho Gaya!', 'Password update ho gaya!');
      setNewPass(''); setNewPass2('');
      setShowPasswordSection(false);
    } catch (e) {
      Alert.alert('Error', e.message);
    } finally {
      setLoading(false);
    }
  };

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

  const changeProfilePhoto = () => {
    Alert.alert(
      'Profile Photo',
      'Photo kaise lagayen?',
      [
        { text: '📷 Camera', onPress: () => pickAndUploadProfilePhoto('camera') },
        { text: '🖼️ Gallery', onPress: () => pickAndUploadProfilePhoto('gallery') },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  };

  const pickAndUploadProfilePhoto = async (source) => {
    let result;
    if (source === 'camera') {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Camera Permission', 'Photo lene ke liye camera ki ijazat zaroori hai.');
        return;
      }
      result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
      });
    } else {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Gallery Permission', 'Photo chunne ke liye gallery ki ijazat zaroori hai.');
        return;
      }
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
      });
    }
    if (result.canceled || !result.assets?.length) return;

    const uri = result.assets[0].uri;
    setPhotoUploading(true);
    try {
      const response = await fetch(uri);
      const blob = await response.blob();
      const path = `${profile.id}/profile.jpg`;
      const { error: uploadError } = await supabase.storage
        .from('worker-photos')
        .upload(path, blob, { contentType: 'image/jpeg', upsert: true });
      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage
        .from('worker-photos')
        .getPublicUrl(path);
      const publicUrl = urlData?.publicUrl || null;

      const { error: updateError } = await supabase
        .from('profiles')
        .update({ profile_photo_url: publicUrl })
        .eq('id', profile.id);
      if (updateError) throw updateError;

      await fetchProfile(profile.id);
    } catch (e) {
      handleSupabaseError({ message: e?.message }, 'Profile photo upload karte waqt');
    } finally {
      setPhotoUploading(false);
    }
  };

  const svcIcon = SERVICE_ICONS[profile?.service_type] || '🔧';

  const avgRating = reviews.length > 0
    ? (reviews.reduce((s, r) => s + (r.rating || 0), 0) / reviews.length).toFixed(1)
    : null;

  const verifStatus = profile?.is_verified
    ? { label: '✅ Verified', color: '#22C55E', bg: '#DCFCE7' }
    : profile?.verification_status === 'pending'
    ? { label: '⏳ Review Mein', color: '#F5A623', bg: '#FEF3DC' }
    : { label: '❌ Unverified', color: '#EF4444', bg: '#FEE2E2' };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>

      {/* ── HERO HEADER ─────────────────────────────────────────────────── */}
      <View style={styles.hero}>
        {/* Avatar with camera overlay */}
        <TouchableOpacity
          style={styles.avatarWrap}
          onPress={changeProfilePhoto}
          disabled={photoUploading}
          activeOpacity={0.85}>
          <View style={styles.avatar}>
            {profile?.profile_photo_url ? (
              <Image source={{ uri: profile.profile_photo_url }} style={styles.avatarImage} />
            ) : (
              <Text style={styles.avatarInitial}>{profile?.name?.[0]?.toUpperCase()}</Text>
            )}
            {photoUploading && (
              <View style={styles.avatarOverlay}>
                <ActivityIndicator color="#fff" size="small" />
              </View>
            )}
          </View>
          {/* Camera badge — bottom right of avatar */}
          <View style={styles.cameraBadge}>
            <Text style={styles.cameraBadgeIcon}>📷</Text>
          </View>
        </TouchableOpacity>

        {/* Name + service badge */}
        <Text style={styles.heroName}>{profile?.name}</Text>
        <View style={styles.heroBadgeRow}>
          <View style={styles.servicePill}>
            <Text style={styles.servicePillText}>{svcIcon} {profile?.service_type?.replace(/_/g, ' ')}</Text>
          </View>
          {profile?.is_verified && (
            <View style={styles.verifiedPill}>
              <Text style={styles.verifiedPillText}>✓ Verified</Text>
            </View>
          )}
        </View>

        {/* Three stat pills */}
        <View style={styles.statRow}>
          <View style={styles.statPill}>
            <Text style={styles.statPillNum}>{jobsDone}</Text>
            <Text style={styles.statPillLabel}>Jobs Done</Text>
          </View>
          <View style={styles.statPillDivider} />
          <View style={styles.statPill}>
            <Text style={styles.statPillNum}>{avgRating ? `${avgRating}★` : '—'}</Text>
            <Text style={styles.statPillLabel}>Rating</Text>
          </View>
          <View style={styles.statPillDivider} />
          <View style={styles.statPill}>
            <Text style={styles.statPillNum}>{profile?.created_at ? formatMonthYear(profile.created_at).split(' ')[1] : '—'}</Text>
            <Text style={styles.statPillLabel}>Member Since</Text>
          </View>
        </View>
      </View>

      {/* Availability + verification status row */}
      <View style={styles.statusBar}>
        <View style={[styles.statusChip, profile?.is_available ? styles.statusChipOn : styles.statusChipOff]}>
          <Text style={[styles.statusChipText, profile?.is_available ? styles.statusChipTextOn : styles.statusChipTextOff]}>
            {profile?.is_available ? '● Online' : '● Offline'}
          </Text>
        </View>
        <View style={[styles.statusChip, { backgroundColor: verifStatus.bg }]}>
          <Text style={[styles.statusChipText, { color: verifStatus.color }]}>{verifStatus.label}</Text>
        </View>
      </View>

      {/* Verification CTA — only when not verified and not pending */}
      {!profile?.is_verified && profile?.verification_status !== 'pending' && (
        <TouchableOpacity style={styles.verifCta} onPress={() => navigation.navigate('Verification')}>
          <View style={{ flex: 1 }}>
            <Text style={styles.verifCtaTitle}>🔐 Account Verify Karein</Text>
            <Text style={styles.verifCtaDesc}>Verify hone ke baad hi bookings milein gi</Text>
          </View>
          <Text style={styles.verifCtaArrow}>→</Text>
        </TouchableOpacity>
      )}
      {profile?.verification_status === 'pending' && (
        <View style={styles.pendingBanner}>
          <Text style={styles.pendingBannerText}>
            ⏳ Verification review mein hai — 24-48 ghante mein update milega
          </Text>
        </View>
      )}

      {/* ── CARD 1 — Bio ─────────────────────────────────────────────────── */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardLabel}>BIO</Text>
          <TouchableOpacity
            style={styles.editPill}
            onPress={() => setEditingBio(!editingBio)}>
            <Text style={styles.editPillText}>{editingBio ? '✕ Cancel' : '✏️ Edit'}</Text>
          </TouchableOpacity>
        </View>
        {editingBio ? (
          <>
            <TextInput
              style={[styles.fieldInput, { minHeight: 90, textAlignVertical: 'top' }]}
              placeholder="Apna tajruba, kaam ka andaz, kya khaas baat hai..."
              value={bio}
              onChangeText={setBio}
              multiline
              placeholderTextColor="#A09DB0"
            />
            <TouchableOpacity style={styles.saveBtn} onPress={saveBio} disabled={saving}>
              {saving
                ? <ActivityIndicator color="#fff" size="small" />
                : <Text style={styles.saveBtnText}>Save Karein</Text>}
            </TouchableOpacity>
          </>
        ) : (
          <Text style={styles.bioText}>
            {bio || 'Bio likhein... customers ko apne kaam ke baare mein batayen.'}
          </Text>
        )}
      </View>

      {/* ── CARD 2 — Skills ──────────────────────────────────────────────── */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardLabel}>SKILLS</Text>
          <TouchableOpacity style={styles.editPill} onPress={() => setShowSkillModal(true)}>
            <Text style={styles.editPillText}>+ Add</Text>
          </TouchableOpacity>
        </View>
        {skills.length === 0 ? (
          <Text style={styles.emptyHint}>Koi skill add nahi ki abhi — customers ko batayein aap kya kar sakte hain</Text>
        ) : (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.skillsScroll}>
              {skills.map((skill, idx) => (
                <TouchableOpacity
                  key={idx}
                  style={styles.skillChip}
                  onPress={() => Alert.alert('Remove?', `"${skill}" hatayein?`, [
                    { text: 'Nahi', style: 'cancel' },
                    { text: 'Hata Do', style: 'destructive', onPress: () => removeSkill(idx) },
                  ])}>
                  <Text style={styles.skillChipText}>{skill}</Text>
                  <Text style={styles.skillChipX}> ×</Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity style={styles.skillAddChip} onPress={() => setShowSkillModal(true)}>
                <Text style={styles.skillAddChipText}>+ Add</Text>
              </TouchableOpacity>
            </ScrollView>
            <Text style={styles.hintTiny}>Tap chip to remove</Text>
          </>
        )}
      </View>

      {/* ── CARD 3 — Working Hours ───────────────────────────────────────── */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardLabel}>WORKING HOURS</Text>
        </View>
        {[
          { key: 'morning',   icon: '🌅', label: 'Subah (Sawer)',   hours: '8am – 12pm' },
          { key: 'afternoon', icon: '☀️', label: 'Dopahar',         hours: '12pm – 5pm' },
          { key: 'evening',   icon: '🌙', label: 'Shaam',           hours: '5pm – 9pm'  },
        ].map((slot, idx, arr) => (
          <View key={slot.key} style={[styles.row, idx === arr.length - 1 && styles.rowLast]}>
            <Text style={styles.rowIcon}>{slot.icon}</Text>
            <View style={styles.rowBody}>
              <Text style={styles.rowTitle}>{slot.label}</Text>
              <Text style={styles.rowSub}>{slot.hours}</Text>
            </View>
            <Switch
              value={workingHours[slot.key] ?? false}
              onValueChange={() => toggleWorkingHour(slot.key)}
              trackColor={{ false: '#D1D0D8', true: '#22C55E' }}
              thumbColor="#fff"
              disabled={togglingHours}
            />
          </View>
        ))}
      </View>

      {/* ── CARD 4 — Reviews ────────────────────────────────────────────── */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardLabel}>REVIEWS</Text>
          {reviews.length > 0 && (
            <View style={styles.ratingPill}>
              <Text style={styles.ratingPillText}>
                ★ {avgRating} · {reviews.length} reviews
              </Text>
            </View>
          )}
        </View>
        {reviewsLoading ? (
          <ActivityIndicator color="#F5A623" />
        ) : reviews.length === 0 ? (
          <Text style={styles.emptyHint}>Abhi koi review nahi — kaam karo aur reviews aayen ge</Text>
        ) : (
          <>
            {(showAllReviews ? reviews : reviews.slice(0, 2)).map((r, idx) => (
              <View key={idx} style={styles.reviewCard}>
                <View style={styles.reviewTop}>
                  <Text style={styles.reviewStars}>
                    {'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}
                  </Text>
                  {!!r.rated_at && (
                    <Text style={styles.reviewDate}>{formatDayMonthYear(r.rated_at)}</Text>
                  )}
                </View>
                {!!r.rating_comment?.trim() && (
                  <Text style={styles.reviewComment}>{r.rating_comment}</Text>
                )}
              </View>
            ))}
            {reviews.length > 2 && (
              <TouchableOpacity
                style={styles.seeAllBtn}
                onPress={() => setShowAllReviews(v => !v)}>
                <Text style={styles.seeAllBtnText}>
                  {showAllReviews ? '▲ Kam Dikhao' : `▼ Sab dekhein (${reviews.length})`}
                </Text>
              </TouchableOpacity>
            )}
          </>
        )}
      </View>

      {/* ── CARD 5 — Courses & Training ─────────────────────────────────── */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardLabel}>COURSES & TRAINING</Text>
          <TouchableOpacity style={styles.editPill} onPress={() => setShowCourseModal(true)}>
            <Text style={styles.editPillText}>+ Add</Text>
          </TouchableOpacity>
        </View>
        {courses.length === 0 ? (
          <Text style={styles.emptyHint}>Koi course ya training add nahi ki abhi tak</Text>
        ) : (
          courses.map((course, idx) => (
            <View key={idx} style={[styles.row, idx === courses.length - 1 && styles.rowLast]}>
              <View style={styles.courseDot} />
              <View style={styles.rowBody}>
                <Text style={styles.rowTitle}>{course.name}</Text>
                {course.org ? <Text style={styles.rowSub}>{course.org}</Text> : null}
              </View>
              <TouchableOpacity
                onPress={() => Alert.alert('Remove?', course.name, [
                  { text: 'Nahi', style: 'cancel' },
                  { text: 'Hata Do', style: 'destructive', onPress: () => removeCourse(idx) },
                ])}>
                <Text style={styles.removeX}>×</Text>
              </TouchableOpacity>
            </View>
          ))
        )}
      </View>

      {/* ── CARD 6 — Account Info (read-only) ───────────────────────────── */}
      <View style={styles.card}>
        <Text style={styles.cardLabel}>ACCOUNT INFO</Text>
        <View style={styles.row}>
          <Text style={styles.rowIcon}>📱</Text>
          <View style={styles.rowBody}>
            <Text style={styles.rowSub}>Phone</Text>
            <Text style={styles.rowTitle}>{profile?.phone || '—'}</Text>
          </View>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowIcon}>🔧</Text>
          <View style={styles.rowBody}>
            <Text style={styles.rowSub}>Trade</Text>
            <Text style={styles.rowTitle}>{svcIcon} {profile?.service_type?.replace(/_/g, ' ')}</Text>
          </View>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowIcon}>🏙️</Text>
          <View style={styles.rowBody}>
            <Text style={styles.rowSub}>Shehar</Text>
            <Text style={styles.rowTitle}>{profile?.city || '—'}</Text>
          </View>
        </View>
        {experience ? (
          <View style={[styles.row, styles.rowLast]}>
            <Text style={styles.rowIcon}>📅</Text>
            <View style={styles.rowBody}>
              <Text style={styles.rowSub}>Tajruba</Text>
              <Text style={styles.rowTitle}>{experience}</Text>
            </View>
          </View>
        ) : <View style={styles.rowLast} />}
      </View>

      {/* ── CARD 7 — Security + Logout ──────────────────────────────────── */}
      <View style={styles.card}>
        <Text style={styles.cardLabel}>ACCOUNT</Text>

        {/* Password row */}
        <TouchableOpacity
          style={styles.row}
          onPress={() => setShowPasswordSection(v => !v)}>
          <Text style={styles.rowIcon}>🔑</Text>
          <View style={styles.rowBody}>
            <Text style={styles.rowTitle}>Password Change</Text>
            <Text style={styles.rowSub}>Apna account password update karein</Text>
          </View>
          <Text style={styles.rowChevron}>{showPasswordSection ? '▲' : '▼'}</Text>
        </TouchableOpacity>

        {/* Inline password form */}
        {showPasswordSection && (
          <View style={styles.inlineForm}>
            <View style={styles.passWrap}>
              <TextInput
                style={styles.passInput}
                placeholder="Naya Password"
                value={newPass}
                onChangeText={setNewPass}
                secureTextEntry={!showPass}
                placeholderTextColor="#A09DB0"
              />
              <TouchableOpacity onPress={() => setShowPass(!showPass)} style={styles.eyeBtn}>
                <Text>{showPass ? '🙈' : '👁️'}</Text>
              </TouchableOpacity>
            </View>
            <TextInput
              style={styles.fieldInput}
              placeholder="Confirm Password"
              value={newPass2}
              onChangeText={setNewPass2}
              secureTextEntry
              placeholderTextColor="#A09DB0"
            />
            <TouchableOpacity
              style={[styles.saveBtn, { backgroundColor: '#22C55E' }]}
              onPress={changePassword}
              disabled={loading}>
              {loading
                ? <ActivityIndicator color="#fff" size="small" />
                : <Text style={styles.saveBtnText}>Password Update Karein</Text>}
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => { setShowPasswordSection(false); setNewPass(''); setNewPass2(''); }}
              style={styles.cancelLink}>
              <Text style={styles.cancelLinkText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Logout row */}
        <TouchableOpacity style={[styles.row, styles.rowLast]} onPress={signOut}>
          <Text style={styles.rowIcon}>🚪</Text>
          <Text style={styles.logoutText}>Logout Karein</Text>
        </TouchableOpacity>
      </View>

      {/* ── Support card ─────────────────────────────────────────────────── */}
      <View style={styles.card}>
        <Text style={styles.cardLabel}>SUPPORT</Text>
        <Text style={styles.supportDesc}>Kaam ya payment mein masla? Hum se baat karein.</Text>
        <TouchableOpacity
          style={styles.whatsappBtn}
          onPress={() => Linking.openURL('https://wa.me/923706325098?text=Zariya+app+mein+madad+chahiye')}>
          <Text style={styles.whatsappBtnText}>💬 WhatsApp pe Rabta Karein</Text>
        </TouchableOpacity>
      </View>

      {/* ── Skill Add Modal ─────────────────────────────────────────────── */}
      <Modal visible={showSkillModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Skill Add Karein</Text>
            <TextInput
              style={styles.fieldInput}
              placeholder="e.g. Solar Panel, CCTV, AC Wiring"
              value={newSkill}
              onChangeText={setNewSkill}
              placeholderTextColor="#A09DB0"
              autoFocus
            />
            <TouchableOpacity style={styles.saveBtn} onPress={addSkill}>
              <Text style={styles.saveBtnText}>Add Karein</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => { setShowSkillModal(false); setNewSkill(''); }}
              style={styles.cancelLink}>
              <Text style={styles.cancelLinkText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── Course Add Modal ────────────────────────────────────────────── */}
      <Modal visible={showCourseModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Course Add Karein</Text>
            <TextInput
              style={styles.fieldInput}
              placeholder="Course ka naam"
              value={newCourse}
              onChangeText={setNewCourse}
              placeholderTextColor="#A09DB0"
              autoFocus
            />
            <TextInput
              style={styles.fieldInput}
              placeholder="Organization (optional)"
              value={newCourseOrg}
              onChangeText={setNewCourseOrg}
              placeholderTextColor="#A09DB0"
            />
            <TouchableOpacity style={styles.saveBtn} onPress={addCourse}>
              <Text style={styles.saveBtnText}>Add Karein</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => { setShowCourseModal(false); setNewCourse(''); setNewCourseOrg(''); }}
              style={styles.cancelLink}>
              <Text style={styles.cancelLinkText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F6F2' },

  // ── Hero header ──────────────────────────────────────────────────────────
  hero: {
    backgroundColor: '#1C1C2E',
    paddingTop: 60, paddingBottom: 28, alignItems: 'center', paddingHorizontal: 20,
  },
  avatarWrap: { position: 'relative', marginBottom: 14 },
  avatar: {
    width: 84, height: 84, borderRadius: 42,
    backgroundColor: '#22C55E', alignItems: 'center', justifyContent: 'center',
    borderWidth: 3, borderColor: 'rgba(255,255,255,0.15)', overflow: 'hidden',
  },
  avatarImage: { width: 84, height: 84, borderRadius: 42 },
  avatarInitial: { color: '#fff', fontSize: 34, fontWeight: '800' },
  avatarOverlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 42,
    alignItems: 'center', justifyContent: 'center',
  },
  cameraBadge: {
    position: 'absolute', bottom: 0, right: 0,
    width: 26, height: 26, borderRadius: 13,
    backgroundColor: '#F5A623', alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: '#1C1C2E',
  },
  cameraBadgeIcon: { fontSize: 12 },
  heroName: { color: '#fff', fontSize: 22, fontWeight: '800', marginBottom: 10 },
  heroBadgeRow: { flexDirection: 'row', gap: 8, marginBottom: 20 },
  servicePill: {
    backgroundColor: '#F5A623', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 5,
  },
  servicePillText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  verifiedPill: {
    backgroundColor: '#22C55E', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 5,
  },
  verifiedPillText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  statRow: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 16, paddingVertical: 14, paddingHorizontal: 8,
    width: '100%',
  },
  statPill: { flex: 1, alignItems: 'center' },
  statPillNum: { color: '#fff', fontSize: 16, fontWeight: '800', marginBottom: 3 },
  statPillLabel: { color: 'rgba(255,255,255,0.45)', fontSize: 10, fontWeight: '600', letterSpacing: 0.3 },
  statPillDivider: { width: 1, height: 30, backgroundColor: 'rgba(255,255,255,0.12)' },

  // Status chips row beneath hero
  statusBar: {
    flexDirection: 'row', gap: 8, paddingHorizontal: 16,
    paddingVertical: 12, backgroundColor: '#1C1C2E',
    borderBottomLeftRadius: 24, borderBottomRightRadius: 24,
  },
  statusChip: { borderRadius: 20, paddingHorizontal: 12, paddingVertical: 5 },
  statusChipOn: { backgroundColor: '#DCFCE7' },
  statusChipOff: { backgroundColor: '#F3F4F6' },
  statusChipText: { fontSize: 12, fontWeight: '700' },
  statusChipTextOn: { color: '#22C55E' },
  statusChipTextOff: { color: '#6B6980' },

  // Verification banners
  verifCta: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#1C1C2E', marginHorizontal: 16, marginTop: 14,
    borderRadius: 16, padding: 16, borderWidth: 1, borderColor: '#F5A623',
  },
  verifCtaTitle: { color: '#fff', fontSize: 14, fontWeight: '800', marginBottom: 3 },
  verifCtaDesc: { color: 'rgba(255,255,255,0.45)', fontSize: 12 },
  verifCtaArrow: { color: '#F5A623', fontSize: 20, fontWeight: '800', marginLeft: 8 },
  pendingBanner: {
    backgroundColor: '#FEF3DC', marginHorizontal: 16, marginTop: 14,
    borderRadius: 14, padding: 14, borderWidth: 1, borderColor: 'rgba(245,166,35,0.4)',
  },
  pendingBannerText: { color: '#D4851A', fontSize: 13, fontWeight: '600', lineHeight: 20 },

  // ── Cards (shared spec) ──────────────────────────────────────────────────
  card: {
    backgroundColor: '#fff', borderRadius: 16, padding: 16,
    marginHorizontal: 16, marginTop: 14,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06, shadowRadius: 8, elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginBottom: 12,
  },
  cardLabel: {
    fontSize: 11, fontWeight: '700', color: '#A09DB0',
    letterSpacing: 1, textTransform: 'uppercase', marginBottom: 12,
  },
  editPill: {
    backgroundColor: '#F7F6F2', borderRadius: 8,
    paddingHorizontal: 10, paddingVertical: 5,
  },
  editPillText: { color: '#F5A623', fontSize: 12, fontWeight: '700' },

  // Bio
  bioText: { fontSize: 13, color: '#4B4960', lineHeight: 21 },

  // Skills horizontal scroll
  skillsScroll: { flexDirection: 'row', gap: 8, paddingBottom: 4 },
  skillChip: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#FEF3DC', borderRadius: 20,
    paddingHorizontal: 14, paddingVertical: 7,
    borderWidth: 1, borderColor: 'rgba(245,166,35,0.3)',
  },
  skillChipText: { color: '#D4851A', fontSize: 13, fontWeight: '700' },
  skillChipX: { color: '#D4851A', fontSize: 14, fontWeight: '800' },
  skillAddChip: {
    backgroundColor: '#F7F6F2', borderRadius: 20,
    paddingHorizontal: 14, paddingVertical: 7,
    borderWidth: 1, borderColor: '#EEECEA',
  },
  skillAddChipText: { color: '#F5A623', fontSize: 13, fontWeight: '700' },
  hintTiny: { fontSize: 10, color: '#C8C6D0', marginTop: 8 },

  // Generic rows (working hours, courses, account)
  row: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F0EEE8',
    gap: 12,
  },
  rowLast: { borderBottomWidth: 0 },
  rowIcon: { fontSize: 18, width: 26, textAlign: 'center' },
  rowBody: { flex: 1 },
  rowTitle: { fontSize: 13, fontWeight: '700', color: '#1C1C2E' },
  rowSub: { fontSize: 11, color: '#A09DB0', marginTop: 1 },
  rowChevron: { color: '#A09DB0', fontSize: 11, fontWeight: '700' },
  courseDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#3B82F6', marginTop: 2 },
  removeX: { color: '#EF4444', fontSize: 20, fontWeight: '700', paddingHorizontal: 4 },

  // Ratings
  ratingPill: {
    backgroundColor: '#FEF3DC', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4,
  },
  ratingPillText: { color: '#D4851A', fontSize: 12, fontWeight: '700' },
  reviewCard: {
    backgroundColor: '#F7F6F2', borderRadius: 12, padding: 12, marginBottom: 8,
    borderWidth: 1, borderColor: '#EEECEA',
  },
  reviewTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  reviewStars: { color: '#F5A623', fontSize: 13 },
  reviewDate: { fontSize: 11, color: '#A09DB0' },
  reviewComment: { fontSize: 13, color: '#4B4960', lineHeight: 19 },
  seeAllBtn: {
    backgroundColor: '#FEF3DC', borderRadius: 10, padding: 11, alignItems: 'center',
    marginTop: 4, borderWidth: 1, borderColor: 'rgba(245,166,35,0.3)',
  },
  seeAllBtnText: { color: '#D4851A', fontWeight: '700', fontSize: 13 },

  // Inline password form
  inlineForm: {
    backgroundColor: '#F7F6F2', borderRadius: 12, padding: 14, marginVertical: 8,
  },
  passWrap: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#fff', borderRadius: 12,
    borderWidth: 1, borderColor: '#EEECEA', marginBottom: 12,
  },
  passInput: { flex: 1, padding: 13, fontSize: 14, color: '#1C1C2E' },
  eyeBtn: { paddingHorizontal: 12 },
  fieldInput: {
    backgroundColor: '#fff', borderRadius: 12, padding: 13,
    fontSize: 14, color: '#1C1C2E', marginBottom: 12,
    borderWidth: 1, borderColor: '#EEECEA',
  },
  saveBtn: { backgroundColor: '#F5A623', borderRadius: 12, padding: 14, alignItems: 'center' },
  saveBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  cancelLink: { alignItems: 'center', paddingVertical: 12 },
  cancelLinkText: { color: '#6B6980', fontSize: 13 },

  // Logout
  logoutText: { color: '#EF4444', fontWeight: '700', fontSize: 14, flex: 1 },

  // Support
  supportDesc: { fontSize: 13, color: '#6B6980', marginBottom: 12, lineHeight: 20 },
  whatsappBtn: { backgroundColor: '#25D366', borderRadius: 12, padding: 13, alignItems: 'center' },
  whatsappBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },

  // Modals
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24,
    padding: 24, paddingBottom: 40,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#1C1C2E', marginBottom: 16 },

  // Misc
  emptyHint: { fontSize: 13, color: '#A09DB0', fontStyle: 'italic', lineHeight: 20 },
});
