/* ─────────────────────────────────────────────────────────────
   ai-lab.js  —  Interpretree 全功能脚本 v3
   涵盖：
   · i18n 语言切换（中 / 英文界面全站切换）
   · 训练模式选择器（5 个模式，互斥高亮，真实切换内容）
   · 原文 TTS 播放、速度、循环
   · MediaRecorder 真实录音（播放 / 重置 / 下载）
   · 录音转写（Web Speech API）
   · AI 教练对话（Minimax / DeepSeek / Gemini → 本地 fallback）
   · AI 朗读 + 暂停（浏览器 TTS）
   · 小树升级机制（每10次练习累计成长，首次升级100次）
   · 🆕 Supabase 数据持久化 + 邮箱验证码登录（Auth OTP）
   · 快捷任务按钮
   · 材料上传
   · 能力报告导出
   · 智能今日练习推荐
   ───────────────────────────────────────────────────────────── */

"use strict";

/* ═══════════════════════════════════════════════════════
   §-1  🔑 Supabase 配置（硬编码）
   👉 在这里填入你的 Supabase 项目 URL 和 Anon Key
   ═══════════════════════════════════════════════════════ */
const SUPABASE_URL  = "https://fjxybmyzhfrgcckvfgwb.supabase.co";
const SUPABASE_KEY  = "sb_publishable_PsZVCwHtHQQJhg_lt7JD6w_JVylLUTr";

document.addEventListener("DOMContentLoaded", () => {
  /* ═══════════════════════════════════════════════════════
     §0  DOM 引用
     ═══════════════════════════════════════════════════════ */
  
  const $ = (id) => document.getElementById(id);
  const $$ = (sel) => document.querySelectorAll(sel);
  
  const chatLog            = $("aiChatLog");
  const chatInput          = $("aiChatInput");
  const chatMode           = $("aiChatMode");
  const sendButton         = $("aiSendButton");
  const apiProviderSelect  = $("apiProviderSelect");
  const customApiKeyInput  = $("customApiKeyInput");
  const sendTranscriptBtn  = $("sendTranscriptButton");
  const promptButton       = $("aiPromptButton");
  const speakButton        = $("aiSpeakButton");
  const stopSpeakButton    = $("aiStopSpeakButton");
  const listenButton       = $("aiListenButton");
  const statusLine         = $("aiStatusLine");
  const statusLineEn       = $("aiStatusLineEn");
  const providerStatus     = $("providerStatus");
  const sourceText         = $("sourceText");
  const shuffleSourceBtn   = $("shuffleSourceBtn");
  const recordButton       = $("recordButton");
  const recordTimer        = $("recordTimer");
  const waveformEl         = $("waveform");
  const playbackBtn        = $("playbackBtn");
  const resetRecordBtn     = $("resetRecordBtn");
  const downloadAudioBtn   = $("downloadAudioBtn");
  const playSourceBtn      = $("playSourceBtn");
  const speedGroup         = $("speedGroup");
  const loopBtn            = $("loopBtn");
  const uploadMaterialBtn  = $("uploadMaterialBtn");
  const materialUpload     = $("materialUpload");
  const uploadStatus       = $("uploadStatus");
  const uploadStatusEn     = $("uploadStatusEn");
  const historyBody        = $("historyBody");
  const scoreDisplay       = $("scoreDisplay");
  const scoreRing          = document.querySelector(".score");
  const exportReportButton = $("exportReportButton");
  const taskBuilderNote    = $("taskBuilderNote");
  const rePracticeBtn      = $("rePracticeBtn");
  const treeAgeLabel       = $("treeAge");
  const langZhBtn          = $("langZh");
  const langEnBtn          = $("langEn");
  
  // 小树升级机制 DOM
  const treeLevelLabel     = $("treeLevelLabel");
  const treeLevelBadge     = $("treeLevelBadge");
  const treeGrowthBar      = $("treeGrowthBar");
  const treeGrowthText     = $("treeGrowthText");
  const practiceCountLabel = $("practiceCountLabel");
  const upgradeNotice      = $("upgradeNotice");
  const treeSvgEl          = $("treeSvg");

  // 登录相关 DOM
  const authOverlay        = $("authOverlay");
  const showLoginBtn       = $("showLoginBtn");
  const logoutBtn          = $("logoutBtn");
  const loginPrompt        = $("loginPrompt");
  const userInfo           = $("userInfo");
  const userEmailDisplay   = $("userEmailDisplay");
  const userAvatar         = $("userAvatar");
  const userSyncStatus     = $("userSyncStatus");
  // OTP 表单
  const tabOtp             = $("tabOtp");
  const tabPassword        = $("tabPassword");
  const otpLoginForm       = $("otpLoginForm");
  const passwordLoginForm  = $("passwordLoginForm");
  const loginEmail         = $("loginEmail");
  const sendOtpBtn         = $("sendOtpBtn");
  const verifyOtpBtn       = $("verifyOtpBtn");
  const otpContainer       = $("otpContainer");
  const authMsg            = $("authMsg");
  // 密码表单
  const pwLoginEmail       = $("pwLoginEmail");
  const pwLoginPassword    = $("pwLoginPassword");
  const pwLoginBtn         = $("pwLoginBtn");
  const authPwMsg          = $("authPwMsg");
  // OTP 输入框
  const otpInputs = [
    $("otp1"), $("otp2"), $("otp3"),
    $("otp4"), $("otp5"), $("otp6")
  ];

  /* ═══════════════════════════════════════════════════════
     §0.1  小树升级机制核心逻辑
     规则：
     · 每完成一次练习 +1 practice_count
     · 每10次练习累计1个成长值 (growth_point)
     · 首次升级需要100次练习 (10 个成长值)
     · 之后每10次练习升一级
     ═══════════════════════════════════════════════════════ */
  
  const TREE_LEVEL_NAMES_ZH = [
    "种子", "幼苗", "小树苗", "幼树", "小树",
    "成长树", "壮年树", "参天树", "智慧树", "传奇树"
  ];
  const TREE_LEVEL_NAMES_EN = [
    "Seed", "Sprout", "Sapling", "Young Tree", "Small Tree",
    "Growing Tree", "Strong Tree", "Towering Tree", "Wisdom Tree", "Legendary Tree"
  ];
  
  let practiceCount = parseInt(localStorage.getItem("interpretree_practice_count")) || 0;
  let treeLevel = parseInt(localStorage.getItem("interpretree_tree_level")) || 0;
  let treeGrowthPoints = parseInt(localStorage.getItem("interpretree_tree_growth")) || 0;
  
  function calculateTreeLevel(practices) {
    if (practices < 100) return 0;
    return Math.floor((practices - 100) / 10) + 1;
  }
  
  function calculateGrowthInCurrentLevel(practices) {
    if (practices < 100) return practices;
    return (practices - 100) % 10;
  }
  
  function getGrowthForNextLevel(practices) {
    if (practices < 100) return 100;
    const remaining = 10 - ((practices - 100) % 10);
    return remaining === 10 ? 0 : remaining;
  }
  
  function getTreeLevelName(level, lang) {
    const names = lang === "en" ? TREE_LEVEL_NAMES_EN : TREE_LEVEL_NAMES_ZH;
    const idx = Math.min(level, names.length - 1);
    return names[idx];
  }
  
  function updateTreeLevelUI() {
    const lang = document.documentElement.getAttribute("data-lang") || "zh";
    const level = calculateTreeLevel(practiceCount);
    const growthInLevel = calculateGrowthInCurrentLevel(practiceCount);
    const oldLevel = treeLevel;
    treeLevel = level;
    
    localStorage.setItem("interpretree_tree_level", String(treeLevel));
    localStorage.setItem("interpretree_practice_count", String(practiceCount));
    localStorage.setItem("interpretree_tree_growth", String(treeGrowthPoints));
    
    if (treeLevelLabel) treeLevelLabel.textContent = `Lv.${treeLevel}`;
    if (treeLevelBadge) treeLevelBadge.textContent = getTreeLevelName(treeLevel, lang);
    if (practiceCountLabel) practiceCountLabel.textContent = `${practiceCount}`;
    
    if (practiceCount < 100) {
      const progress = Math.round((practiceCount / 100) * 100);
      if (treeGrowthBar) treeGrowthBar.style.width = progress + "%";
      if (treeGrowthText) treeGrowthText.textContent = lang === "en" 
        ? `${practiceCount}/100 to Lv.1` 
        : `${practiceCount}/100 升至 Lv.1`;
    } else {
      const progress = Math.round((growthInLevel / 10) * 100);
      if (treeGrowthBar) treeGrowthBar.style.width = progress + "%";
      if (treeGrowthText) treeGrowthText.textContent = lang === "en"
        ? `${growthInLevel}/10 to Lv.${level + 1}`
        : `${growthInLevel}/10 升至 Lv.${level + 1}`;
    }
    
    if (level > oldLevel && oldLevel >= 0) {
      showUpgradeNotice(level, lang);
    }
    
    if (treeAgeLabel) treeAgeLabel.textContent = String(practiceCount);
    
    updateTreeVisual(level);
  }
  
  function showUpgradeNotice(level, lang) {
    if (!upgradeNotice) return;
    const name = getTreeLevelName(level, lang);
    upgradeNotice.textContent = lang === "en" 
      ? `🎉 Level Up! Your tree is now: ${name} (Lv.${level})` 
      : `🎉 升级了！你的小树现在是：${name} (Lv.${level})`;
    upgradeNotice.classList.add("show");
    setTimeout(() => upgradeNotice.classList.remove("show"), 5000);
  }
  
  function updateTreeVisual(level) {
    if (!treeSvgEl) return;
    const scale = 1 + level * 0.08;
    treeSvgEl.style.transform = `scale(${scale})`;
    treeSvgEl.style.transition = "transform 0.6s cubic-bezier(0.34, 1.56, 0.64, 1)";
    
    const leaves = treeSvgEl.querySelectorAll(".tree-leaf");
    leaves.forEach((leaf, idx) => {
      if (idx < Math.min(practiceCount, leaves.length)) {
        const hue = 120 + (level * 5);
        const saturation = 40 + Math.min(level * 5, 30);
        const lightness = 45 + Math.min(level * 2, 20);
        leaf.setAttribute("fill", `hsl(${hue}, ${saturation}%, ${lightness}%)`);
      } else {
        leaf.setAttribute("fill", "#e9f8ee");
      }
    });
    
    const trunk = treeSvgEl.querySelector(".tree-trunk");
    if (trunk) {
      const trunkWidth = 16 + level * 2;
      const trunkHeight = 70 + level * 5;
      trunk.setAttribute("width", String(trunkWidth));
      trunk.setAttribute("height", String(trunkHeight));
      trunk.setAttribute("x", String(56 - level));
    }
  }
  
  function incrementPractice() {
    practiceCount++;
    treeGrowthPoints = Math.floor(practiceCount / 10);
    updateTreeLevelUI();
    syncToSupabase();
  }
  
  // 初始化树等级 UI
  updateTreeLevelUI();

  /* ═══════════════════════════════════════════════════════
     §0.2  🆕 Supabase 数据持久化（硬编码版）
     使用顶部定义的 SUPABASE_URL 和 SUPABASE_KEY
     ═══════════════════════════════════════════════════════ */
  
  let supabaseClient = null;
  let currentUserId = null;  // 登录后使用 Supabase Auth 的 userId
  
  function initSupabase() {
    const url = SUPABASE_URL;
    const key = SUPABASE_KEY;
    
    // 如果未配置，使用本地模式
    if (!url || url === "YOUR_SUPABASE_PROJECT_URL" || !key || key === "YOUR_SUPABASE_ANON_KEY") {
      console.log("[Interpretree] Supabase 未配置，使用本地存储模式");
      return false;
    }
    
    try {
      if (typeof supabase !== "undefined" && supabase.createClient) {
        supabaseClient = supabase.createClient(url, key);
        console.log("[Interpretree] Supabase 已连接");
        return true;
      }
    } catch (err) {
      console.warn("[Interpretree] Supabase 初始化失败:", err);
    }
    return false;
  }
  
  async function syncToSupabase() {
    if (!supabaseClient || !currentUserId) return;
    
    const abilityProfile = {
      completeness: parseInt(localStorage.getItem("interpretree_ability_completeness")) || 70,
      accuracy: parseInt(localStorage.getItem("interpretree_ability_accuracy")) || 70,
      fluency: parseInt(localStorage.getItem("interpretree_ability_fluency")) || 70,
      delivery: parseInt(localStorage.getItem("interpretree_ability_delivery")) || 70,
      terminology: parseInt(localStorage.getItem("interpretree_ability_terminology")) || 70
    };
    
    const today = new Date().toISOString().split('T')[0];
    
    const data = {
      user_id: currentUserId,
      tree_level: treeLevel,
      tree_growth: treeGrowthPoints,
      practice_count: practiceCount,
      total_practice_count: practiceCount,
      ability_profile: abilityProfile,
      last_practice_date: today
    };
    
    try {
      const { error } = await supabaseClient
        .from("user_progress")
        .upsert(data, { onConflict: "user_id" });
      
      if (error) {
        console.warn("Supabase sync error:", error.message);
      }
    } catch (err) {
      console.warn("Supabase sync exception:", err);
    }
  }
  
  async function loadFromSupabase() {
    if (!supabaseClient || !currentUserId) return;
    
    try {
      const { data, error } = await supabaseClient
        .from("user_progress")
        .select("*")
        .eq("user_id", currentUserId)
        .single();
      
      if (error || !data) return;
      
      practiceCount = Math.max(practiceCount, data.practice_count || 0);
      treeLevel = Math.max(treeLevel, data.tree_level || 0);
      treeGrowthPoints = Math.max(treeGrowthPoints, data.tree_growth || 0);
      
      localStorage.setItem("interpretree_practice_count", String(practiceCount));
      localStorage.setItem("interpretree_tree_level", String(treeLevel));
      localStorage.setItem("interpretree_tree_growth", String(treeGrowthPoints));
      
      if (data.ability_profile) {
        const ap = data.ability_profile;
        if (ap.completeness) localStorage.setItem("interpretree_ability_completeness", String(ap.completeness));
        if (ap.accuracy) localStorage.setItem("interpretree_ability_accuracy", String(ap.accuracy));
        if (ap.fluency) localStorage.setItem("interpretree_ability_fluency", String(ap.fluency));
        if (ap.delivery) localStorage.setItem("interpretree_ability_delivery", String(ap.delivery));
        if (ap.terminology) localStorage.setItem("interpretree_ability_terminology", String(ap.terminology));
      }
      
      updateTreeLevelUI();
      updateAbilityUI();
    } catch (err) {
      console.warn("Supabase load error:", err);
    }
  }
  
  async function savePracticeRecord(mode, material, score, issue, aiFeedback, provider) {
    if (!supabaseClient || !currentUserId) return;
    
    try {
      await supabaseClient.from("practice_records").insert({
        user_id: currentUserId,
        mode, material, score, issue, ai_feedback: aiFeedback, provider
      });
    } catch (err) {
      console.warn("Save practice record error:", err);
    }
  }
  
  async function saveAIFeedback(mode, sourceTextContent, studentText, aiReply, score, provider) {
    if (!supabaseClient || !currentUserId) return;
    
    try {
      await supabaseClient.from("ai_feedback_history").insert({
        user_id: currentUserId,
        mode,
        source_text: sourceTextContent,
        student_text: studentText,
        ai_reply: aiReply,
        score,
        provider
      });
    } catch (err) {
      console.warn("Save AI feedback error:", err);
    }
  }
  
  async function saveTodayExercise(exerciseData) {
    if (!supabaseClient || !currentUserId) return;
    
    const today = new Date().toISOString().split('T')[0];
    
    try {
      await supabaseClient.from("today_exercises").upsert({
        user_id: currentUserId,
        exercise_data: exerciseData,
        last_exercise_date: today
      }, { onConflict: "user_id" });
    } catch (err) {
      console.warn("Save today exercise error:", err);
    }
  }
  
  async function loadTodayExercise() {
    if (!supabaseClient || !currentUserId) return null;
    
    const today = new Date().toISOString().split('T')[0];
    
    try {
      const { data, error } = await supabaseClient
        .from("today_exercises")
        .select("*")
        .eq("user_id", currentUserId)
        .single();
      
      if (error || !data) return null;
      if (data.last_exercise_date !== today) return null;
      return data.exercise_data;
    } catch (err) {
      return null;
    }
  }
  
  function updateAbilityUI() {
    const rows = $$(".ability-row");
    if (!rows.length) return;
    const dims = ["completeness", "accuracy", "fluency", "delivery", "terminology"];
    rows.forEach((row, idx) => {
      if (idx >= dims.length) return;
      const val = parseInt(localStorage.getItem(`interpretree_ability_${dims[idx]}`)) || 70;
      const bar = row.querySelector("i");
      const num = row.querySelector("strong");
      if (bar) bar.style.width = val + "%";
      if (num) num.textContent = String(val);
    });
  }

  /* ═══════════════════════════════════════════════════════
     §0.3  🔐 Supabase Auth — 邮箱验证码登录
     支持两种方式：
     1️⃣ Magic Link / OTP 验证码（发送到邮箱的 6 位数字）
     2️⃣ 传统邮箱+密码登录
     ═══════════════════════════════════════════════════════ */
  
  let currentUser = null;

  function setAuthMsg(msg, type) {
    if (!authMsg) return;
    authMsg.textContent = msg;
    authMsg.className = "auth-msg " + (type || "");
  }
  
  function setPwAuthMsg(msg, type) {
    if (!authPwMsg) return;
    authPwMsg.textContent = msg;
    authPwMsg.className = "auth-msg " + (type || "");
  }

  function closeAuthModal() {
    if (authOverlay) authOverlay.classList.remove("show");
  }

  function openAuthModal() {
    if (authOverlay) authOverlay.classList.add("show");
  }

  function updateUserUI(user) {
    currentUser = user;
    
    if (!user) {
      // 未登录状态
      if (loginPrompt) loginPrompt.style.display = "";
      if (userInfo) userInfo.style.display = "none";
      if (logoutBtn) logoutBtn.style.display = "none";
      if (userSyncStatus) userSyncStatus.textContent = "";
      currentUserId = null;
      return;
    }
    
    // 已登录状态
    if (loginPrompt) loginPrompt.style.display = "none";
    if (userInfo) userInfo.style.display = "flex";
    if (logoutBtn) logoutBtn.style.display = "";
    
    // 显示用户邮箱
    const email = user.email || user.user_metadata?.email || "";
    if (userEmailDisplay) userEmailDisplay.textContent = email;
    
    // 头像显示首字母
    const initial = email.charAt(0).toUpperCase();
    if (userAvatar) userAvatar.textContent = initial;
    
    // 设置当前用户 ID
    currentUserId = user.id;
    
    // 更新同步状态
    if (supabaseClient) {
      if (userSyncStatus) userSyncStatus.textContent = "☁️ 已连接";
      // 加载云端数据
      loadFromSupabase();
    } else {
      if (userSyncStatus) userSyncStatus.textContent = "☁️ 本地模式";
    }
  }

  // ── 发送 OTP 验证码 ──
  async function sendOTP() {
    if (!supabaseClient) {
      setAuthMsg("⚠️ 数据库未连接，请先配置 Supabase。", "error");
      return;
    }
    
    const email = loginEmail?.value.trim();
    if (!email) {
      setAuthMsg("请输入邮箱地址", "error");
      return;
    }
    
    // 简单邮箱格式校验
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setAuthMsg("请输入有效的邮箱地址", "error");
      return;
    }
    
    try {
      setAuthMsg("正在发送验证码...", "info");
      if (sendOtpBtn) { sendOtpBtn.disabled = true; sendOtpBtn.textContent = "发送中..."; }
      
      // Supabase Auth: 发送 OTP 到邮箱
      const { data, error } = await supabaseClient.auth.signInWithOtp({
        email: email,
        options: {
          emailRedirectTo: window.location.origin,
        }
      });
      
      if (error) throw error;
      
      // 显示 OTP 输入框
      if (otpContainer) otpContainer.classList.add("show");
      if (verifyOtpBtn) verifyOtpBtn.style.display = "";
      if (sendOtpBtn) { sendOtpBtn.disabled = false; sendOtpBtn.textContent = "重新发送"; }
      
      setAuthMsg(`✅ 验证码已发送至 ${email}，请查收邮件并输入 6 位验证码`, "success");
      
      // 聚焦第一个 OTP 输入框
      if (otpInputs[0]) otpInputs[0].focus();
      
    } catch (err) {
      console.error("OTP send error:", err);
      setAuthMsg(`❌ 发送失败: ${err.message}`, "error");
      if (sendOtpBtn) { sendOtpBtn.disabled = false; sendOtpBtn.textContent = "发送验证码"; }
    }
  }

  // ── 验证 OTP 并登录 ──
  async function verifyOTP() {
    if (!supabaseClient) return;
    
    const email = loginEmail?.value.trim();
    const token = otpInputs.map(inp => inp?.value || "").join("");
    
    if (token.length !== 6) {
      setAuthMsg("请输入完整的 6 位验证码", "error");
      return;
    }
    
    try {
      setAuthMsg("正在验证...", "info");
      if (verifyOtpBtn) { verifyOtpBtn.disabled = true; verifyOtpBtn.textContent = "验证中..."; }
      
      // Supabase Auth: 用 OTP token 验证
      const { data, error } = await supabaseClient.auth.verifyOtp({
        email: email,
        token: token,
        type: 'email'
      });
      
      if (error) throw error;
      
      if (data.user) {
        setAuthMsg("✅ 登录成功！", "success");
        updateUserUI(data.user);
        
        setTimeout(() => {
          closeAuthModal();
          resetAuthForm();
          
          // 同步数据
          if (supabaseClient) syncToSupabase();
        }, 800);
      } else {
        throw new Error("验证失败，请检查验证码是否正确");
      }
      
    } catch (err) {
      console.error("OTP verify error:", err);
      setAuthMsg(`❌ 验证失败: ${err.message}`, "error");
      if (verifyOtpBtn) { verifyOtpBtn.disabled = false; verifyOtpBtn.textContent = "验证并登录"; }
    }
  }

  // ── 密码登录 ──
  async function passwordLogin() {
    if (!supabaseClient) {
      setPwAuthMsg("⚠️ 数据库未连接，请先配置 Supabase。", "error");
      return;
    }
    
    const email = pwLoginEmail?.value.trim();
    const password = pwLoginPassword?.value;
    
    if (!email || !password) {
      setPwAuthMsg("请输入邮箱和密码", "error");
      return;
    }
    
    try {
      setPwAuthMsg("正在登录...", "info");
      if (pwLoginBtn) { pwLoginBtn.disabled = true; pwLoginBtn.textContent = "登录中..."; }
      
      const { data, error } = await supabaseClient.auth.signInWithPassword({
        email: email,
        password: password
      });
      
      if (error) throw error;
      
      if (data.user) {
        setPwAuthMsg("✅ 登录成功！", "success");
        updateUserUI(data.user);
        
        setTimeout(() => {
          closeAuthModal();
          resetAuthForm();
          if (supabaseClient) syncToSupabase();
        }, 800);
      }
      
    } catch (err) {
      console.error("Password login error:", err);
      setPwAuthMsg(`❌ 登录失败: ${err.message}`, "error");
      if (pwLoginBtn) { pwLoginBtn.disabled = false; pwLoginBtn.textContent = "登录"; }
    }
  }

  // ── 退出登录 ──
  async function handleLogout() {
    try {
      if (supabaseClient) {
        await supabaseClient.auth.signOut();
      }
      currentUser = null;
      currentUserId = null;
      updateUserUI(null);
    } catch (err) {
      console.warn("Logout error:", err);
      // 即使出错也清除本地状态
      currentUser = null;
      currentUserId = null;
      updateUserUI(null);
    }
  }

  // ── 重置登录表单 ──
  function resetAuthForm() {
    if (loginEmail) loginEmail.value = "";
    if (otpContainer) otpContainer.classList.remove("show");
    if (verifyOtpBtn) verifyOtpBtn.style.display = "none";
    if (sendOtpBtn) { sendOtpBtn.disabled = false; sendOtpBtn.textContent = "发送验证码"; }
    if (authMsg) authMsg.textContent = "";
    if (pwLoginEmail) pwLoginEmail.value = "";
    if (pwLoginPassword) pwLoginPassword.value = "";
    if (authPwMsg) authPwMsg.textContent = "";
    otpInputs.forEach(inp => { if (inp) inp.value = ""; });
  }

  // ── Tab 切换 ──
  function switchAuthTab(tabName) {
    if (tabName === "otp") {
      if (tabOtp) tabOtp.classList.add("active");
      if (tabPassword) tabPassword.classList.remove("active");
      if (otpLoginForm) otpLoginForm.style.display = "";
      if (passwordLoginForm) passwordLoginForm.style.display = "none";
    } else {
      if (tabOtp) tabOtp.classList.remove("active");
      if (tabPassword) tabPassword.classList.add("active");
      if (otpLoginForm) otpLoginForm.style.display = "none";
      if (passwordLoginForm) passwordLoginForm.style.display = "";
    }
  }

  // ── OTP 输入框自动跳转 ──
  otpInputs.forEach((input, idx) => {
    if (!input) return;
    input.addEventListener("input", () => {
      if (input.value.length === 1 && idx < otpInputs.length - 1) {
        otpInputs[idx + 1]?.focus();
      }
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Backspace" && !input.value && idx > 0) {
        otpInputs[idx - 1]?.focus();
      }
    });
    input.addEventListener("paste", (e) => {
      e.preventDefault();
      const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
      pasted.split("").forEach((ch, i) => {
        if (otpInputs[i]) otpInputs[i].value = ch;
      });
      if (pasted.length > 0) {
        otpInputs[Math.min(pasted.length, 6) - 1]?.focus();
      }
    });
  });

  // ── 绑定登录事件 ──
  if (showLoginBtn) showLoginBtn.addEventListener("click", openAuthModal);
  if (logoutBtn) logoutBtn.addEventListener("click", handleLogout);
  if (sendOtpBtn) sendOtpBtn.addEventListener("click", sendOTP);
  if (verifyOtpBtn) verifyOtpBtn.addEventListener("click", verifyOTP);
  if (pwLoginBtn) pwLoginBtn.addEventListener("click", passwordLogin);
  if (tabOtp) tabOtp.addEventListener("click", () => switchAuthTab("otp"));
  if (tabPassword) tabPassword.addEventListener("click", () => switchAuthTab("password"));

  // 点击遮罩关闭弹窗
  if (authOverlay) {
    authOverlay.addEventListener("click", (e) => {
      if (e.target === authOverlay) closeAuthModal();
    });
  }

  // Enter 键提交
  if (loginEmail) {
    loginEmail.addEventListener("keydown", (e) => {
      if (e.key === "Enter") sendOTP();
    });
  }
  if (pwLoginPassword) {
    pwLoginPassword.addEventListener("keydown", (e) => {
      if (e.key === "Enter") passwordLogin();
    });
  }

  // ── 监听 Supabase Auth 状态变化 ──
  async function checkExistingSession() {
    if (!supabaseClient) {
      updateUserUI(null);
      return;
    }
    
    try {
      const { data: { session }, error } = await supabaseClient.auth.getSession();
      
      if (error) {
        console.warn("Session check error:", error);
        updateUserUI(null);
        return;
      }
      
      if (session?.user) {
        updateUserUI(session.user);
      } else {
        updateUserUI(null);
      }
    } catch (err) {
      console.warn("Session check exception:", err);
      updateUserUI(null);
    }
  }

  // ── 监听认证状态变化（自动刷新页面时保持登录） ──
  if (typeof supabase !== "undefined") {
    // 延迟监听确保 client 已初始化
    document.addEventListener("DOMContentLoaded", () => {
      // 稍后检查 session
      setTimeout(checkExistingSession, 500);
    });
  }

  // 初始化 Supabase 连接
  initSupabase();
  // 检查已有会话
  setTimeout(() => checkExistingSession(), 800);

  /* ═══════════════════════════════════════════════════════
     §1  多模型前端界面控制与 Key 本地保存
     ═══════════════════════════════════════════════════════ */
  if (apiProviderSelect && customApiKeyInput) {
    apiProviderSelect.addEventListener("change", () => {
      const provider = apiProviderSelect.value;
      if (provider === "minimax") {
        customApiKeyInput.style.display = "none";
      } else {
        customApiKeyInput.style.display = "inline-block";
        customApiKeyInput.value = localStorage.getItem(`api_key_${provider}`) || "";
      }
    });
    customApiKeyInput.addEventListener("input", () => {
      const provider = apiProviderSelect.value;
      if (provider !== "minimax") {
        localStorage.setItem(`api_key_${provider}`, customApiKeyInput.value.trim());
      }
    });
  }
  
  /* ═══════════════════════════════════════════════════════
     §2  i18n — 全站中 / 英切换
     ═══════════════════════════════════════════════════════ */
  function setLang(lang) {
    document.documentElement.setAttribute("data-lang", lang);
    if (langZhBtn) langZhBtn.classList.toggle("active", lang === "zh");
    if (langEnBtn) langEnBtn.classList.toggle("active", lang === "en");
    if (chatMode) {
      Array.from(chatMode.options).forEach(option => {
        option.hidden = false;
        option.textContent = lang === "en"
          ? (option.dataset.labelEn || option.textContent)
          : (option.dataset.labelZh || option.textContent);
      });
    }
    if (chatInput) {
      chatInput.placeholder = lang === "zh"
        ? "第一行粘贴原文，第二行写你的口译/重述，然后提交给 AI 反馈。"
        : "Paste the source on line 1, write your interpreting/paraphrase on line 2, then submit for AI feedback.";
    }
    localStorage.setItem("interpretree-lang", lang);
    updateTreeLevelUI();
  }
  window.setLang = setLang;
  const savedLang = localStorage.getItem("interpretree-lang") || "zh";
  setLang(savedLang);
  
  /* ═══════════════════════════════════════════════════════
     §3  训练模式内容库
     ═══════════════════════════════════════════════════════ */
  const modeContent = {
    "zh-zh": { coachMode: "zh-zh", label: { zh: "中中源语重述", en: "ZH to ZH Paraphrase" }, prompt: "技术不断发展，学生不能只会用工具，也要知道怎样理性判断和使用工具。" },
    "zh-en": { coachMode: "zh-en", label: { zh: "中英重述 / 中译英", en: "C to E Paraphrase" }, prompt: "Over the next three years, AI will play a more important role in education, especially in personalized learning and real-time feedback." },
    "en-en": { coachMode: "en-en", label: { zh: "英英源语重述", en: "EN to EN Paraphrase" }, prompt: "Good interpreting requires language knowledge, memory, reformulation skills, and quick decisions." },
    "live-zh-en": { coachMode: "zh-en", label: { zh: "中译英", en: "C to E Live" }, prompt: "In the current global economic environment, supply chain resilience has become essential for business survival." },
    "en-zh": { coachMode: "en-zh", label: { zh: "英译中", en: "E to C" }, prompt: "AI 工具可以支持语言学习者，但不能替代刻意练习和人的判断。" }
  };
  const modeSourcePools = {
    "zh-zh": ["随着技术发展，学习者不仅需要掌握工具，更需要理解如何批判性地使用工具。", "高质量的源语重述不是换几个词，而是在保留逻辑关系的基础上重新组织信息。", "课堂讨论可以帮助学生暴露理解盲点，也能训练他们把复杂概念说得更清楚。"],
    "zh-en": ["未来三年，人工智能将在教育领域发挥更重要的作用，尤其是在个性化学习和实时反馈方面。", "到 2028 年，超过 60% 的高校课程将尝试引入 AI 辅助反馈，但教师仍需负责最终评价。", "在当前的全球经济环境下，供应链的韧性成为企业长期生存和风险管理的关键。"],
    "en-en": ["Effective interpreting requires not only bilingual knowledge, but also memory, reformulation, and quick decision-making.", "Students often improve faster when feedback is specific, timely, and connected to a second attempt.", "A strong paraphrase preserves the speaker's intention while making the expression clearer and more natural."],
    "live-zh-en": ["在当前的全球经济环境下，供应链的韧性成为企业生存的关键。", "许多城市正在用数据平台改善公共交通，但隐私保护和公平性仍然是核心挑战。", "如果学生只依赖自动翻译，他们可能会忽视语境、语气和真实交际目的。"],
    "en-zh": ["AI tools can support language learners, but they cannot replace deliberate practice and human judgment.", "Universities are redesigning assessment because students now have access to powerful generative tools.", "Immediate feedback is useful only when learners understand the reason behind each correction."]
  };
  const sourceIndexByMode = Object.fromEntries(Object.keys(modeSourcePools).map(mode => [mode, 0]));
  let currentMode = "zh-en";
  function currentSourceForMode(modeKey) { const list = modeSourcePools[modeKey] || modeSourcePools["zh-en"]; return list[sourceIndexByMode[modeKey] || 0] || list[0] || ""; }
  function defaultInputForMode(modeKey) { const item = modeContent[modeKey] || modeContent["zh-en"]; return [currentSourceForMode(modeKey), item.prompt].filter(Boolean).join("\n"); }
  function isDefaultTrainingInput(value) {
    const trimmed = (value || "").trim();
    if (!trimmed) return true;
    return Object.keys(modeContent).some(modeKey => {
      const item = modeContent[modeKey];
      const sources = modeSourcePools[modeKey] || [];
      return trimmed === item.prompt || sources.some(src => trimmed === [src, item.prompt].join("\n"));
    });
  }
  function setMode(modeKey, options = {}) {
    const item = modeContent[modeKey] || modeContent["zh-en"];
    const previousInput = chatInput ? chatInput.value : "";
    const shouldFillInput = options.forcePrompt || isDefaultTrainingInput(previousInput);
    currentMode = modeKey;
    $$("[data-mode-button]").forEach(btn => btn.classList.toggle("active", btn.dataset.modeButton === modeKey));
    if (sourceText) sourceText.textContent = currentSourceForMode(modeKey);
    if (chatInput && shouldFillInput) chatInput.value = defaultInputForMode(modeKey);
    if (chatMode) chatMode.value = item.coachMode;
    const lang = document.documentElement.getAttribute("data-lang") || "zh";
    setStatus(lang === "zh" ? `已切换到「${item.label.zh}」` : `Switched to "${item.label.en}"`);
  }
  function shuffleSource() {
    const list = modeSourcePools[currentMode] || modeSourcePools["zh-en"];
    if (!list?.length) return;
    const oldInput = chatInput ? chatInput.value : "";
    let next = Math.floor(Math.random() * list.length);
    if (list.length > 1 && next === (sourceIndexByMode[currentMode] || 0)) next = (next + 1) % list.length;
    sourceIndexByMode[currentMode] = next;
    if (uploadedMediaAudio) {
      uploadedMediaAudio.pause();
      URL.revokeObjectURL(uploadedMediaAudio.src);
      uploadedMediaAudio = null;
    }
    if (sourceText) sourceText.textContent = list[next];
    if (chatInput && isDefaultTrainingInput(oldInput)) chatInput.value = defaultInputForMode(currentMode);
    const lang = document.documentElement.getAttribute("data-lang") || "zh";
    setStatus(lang === "zh" ? "已换一题，当前训练模式保持不变。" : "New prompt loaded. Mode unchanged.");
  }
  window.setMode = setMode;
  
  $$("[data-mode-button]").forEach(btn => {
    btn.addEventListener("click", () => setMode(btn.dataset.modeButton));
  });
  
  /* ═══════════════════════════════════════════════════════
     §4  状态提示
     ═══════════════════════════════════════════════════════ */
  function setStatus(text, enText) {
    const lang = document.documentElement.getAttribute("data-lang") || "zh";
    if (enText !== undefined) {
      if (statusLine) statusLine.textContent = text;
      if (statusLineEn) statusLineEn.textContent = enText;
      return;
    }
    if (lang === "en") {
      if (statusLineEn) statusLineEn.textContent = text;
    } else if (statusLine) {
      statusLine.textContent = text;
    }
  }
  
  function setProviderStatus(text, state = "normal") {
    if (!providerStatus) return;
    providerStatus.textContent = text;
    providerStatus.classList.toggle("live", state === "live");
    providerStatus.classList.toggle("green", state === "green");
  }
  
  /* ═══════════════════════════════════════════════════════
     §5  原文 TTS 播放 / 速度 / 循环
     ═══════════════════════════════════════════════════════ */
  let sourceSpeaking = false;
  let sourceLooping = false;
  let sourceSpeed = 1.0;
  const SPEEDS = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0];
  let uploadedMediaAudio = null;

  // 倍速选择组
  if (speedGroup) {
    speedGroup.querySelectorAll(".speed-chip").forEach(chip => {
      chip.addEventListener("click", () => {
        sourceSpeed = parseFloat(chip.dataset.speed);
        // 更新激活状态
        speedGroup.querySelectorAll(".speed-chip").forEach(c => c.classList.remove("active"));
        chip.classList.add("active");
        // 应用倍速
        if (uploadedMediaAudio) {
          uploadedMediaAudio.playbackRate = sourceSpeed;
        } else if (sourceSpeaking) {
          window.speechSynthesis.cancel();
          playSource();
        }
      });
    });
    // 默认选中 1.0×
    const defaultChip = speedGroup.querySelector('.speed-chip[data-speed="1.0"]');
    if (defaultChip) {
      speedGroup.querySelectorAll(".speed-chip").forEach(c => c.classList.remove("active"));
      defaultChip.classList.add("active");
    }
  }
  
  if (loopBtn) {
    loopBtn.addEventListener("click", () => {
      sourceLooping = !sourceLooping;
      loopBtn.classList.toggle("active-loop", sourceLooping);
      const lang = document.documentElement.getAttribute("data-lang") || "zh";
      loopBtn.querySelector("[data-zh]").textContent = sourceLooping ? "取消循环" : "循环单句";
      loopBtn.querySelector("[data-en]").textContent = sourceLooping ? "Stop Loop" : "Loop";
      if (uploadedMediaAudio) {
        uploadedMediaAudio.loop = sourceLooping;
      }
    });
  }
  
  function playSource() {
    if (uploadedMediaAudio) {
      uploadedMediaAudio.playbackRate = sourceSpeed;
      uploadedMediaAudio.loop = sourceLooping;
      uploadedMediaAudio.play();
      sourceSpeaking = true;
      if (playSourceBtn) {
        playSourceBtn.querySelector("[data-zh]").textContent = "播放中…";
        playSourceBtn.querySelector("[data-en]").textContent = "Playing…";
      }
      uploadedMediaAudio.onended = () => {
        if (!sourceLooping) {
          sourceSpeaking = false;
          if (playSourceBtn) {
            playSourceBtn.querySelector("[data-zh]").textContent = "播放原文";
            playSourceBtn.querySelector("[data-en]").textContent = "Play Source";
          }
        }
      };
      return;
    }
  
    if (!window.speechSynthesis) return;
    const text = sourceText ? sourceText.textContent : "";
    if (!text.trim()) return;
  
    window.speechSynthesis.cancel();
    sourceSpeaking = true;
  
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = /[\u4e00-\u9fff]/.test(text) ? "zh-CN" : "en-US";
    utter.rate = sourceSpeed;
  
    utter.onend = () => {
      sourceSpeaking = false;
      if (sourceLooping) setTimeout(playSource, 400);
      if (playSourceBtn) {
        playSourceBtn.querySelector("[data-zh]").textContent = "播放原文";
        playSourceBtn.querySelector("[data-en]").textContent = "Play Source";
      }
    };
    utter.onerror = () => { sourceSpeaking = false; };
  
    if (playSourceBtn) {
      playSourceBtn.querySelector("[data-zh]").textContent = "播放中…";
      playSourceBtn.querySelector("[data-en]").textContent = "Playing…";
    }
    window.speechSynthesis.speak(utter);
  }
  
  if (playSourceBtn) {
    playSourceBtn.addEventListener("click", () => {
      if (sourceSpeaking) {
        if (uploadedMediaAudio) {
          uploadedMediaAudio.pause();
          uploadedMediaAudio.currentTime = 0;
        } else {
          window.speechSynthesis.cancel();
        }
        sourceSpeaking = false;
        playSourceBtn.querySelector("[data-zh]").textContent = "播放原文";
        playSourceBtn.querySelector("[data-en]").textContent = "Play Source";
      } else {
        playSource();
      }
    });
  }
  
  /* ═══════════════════════════════════════════════════════
     §6  录音（MediaRecorder）
     ═══════════════════════════════════════════════════════ */
  let mediaRecorder = null;
  let recordedChunks = [];
  let recordedBlob = null;
  let recordedObjectUrl = null;
  let recordSeconds = 0;
  let recordInterval = null;
  let isRecording = false;
  
  function formatTime(s) {
    return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  }
  function setWaveform(active) {
    if (!waveformEl) return;
    waveformEl.classList.toggle("idle", !active);
  }
  function enablePlaybackControls(enabled) {
    const ready = Boolean(enabled && recordedBlob && recordedObjectUrl);
    if (playbackBtn) playbackBtn.disabled = !ready;
    if (downloadAudioBtn) downloadAudioBtn.disabled = !ready;
  }
  async function startRecording() {
    const lang = document.documentElement.getAttribute("data-lang") || "zh";
    if (!navigator.mediaDevices?.getUserMedia) { setStatus(lang === "zh" ? "当前浏览器无法调用麦克风，请换用 Chrome 或 Edge。" : "This browser cannot access the microphone. Try Chrome or Edge."); return; }
    if (!window.MediaRecorder) { setStatus(lang === "zh" ? "当前浏览器不支持 MediaRecorder，无法保存录音。" : "MediaRecorder is not supported, so audio cannot be saved."); return; }
    let stream = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordedChunks = []; recordedBlob = null;
      if (recordedObjectUrl) URL.revokeObjectURL(recordedObjectUrl);
      recordedObjectUrl = null; enablePlaybackControls(false);
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : MediaRecorder.isTypeSupported("audio/mp4") ? "audio/mp4" : "";
      mediaRecorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      mediaRecorder.ondataavailable = (e) => { if (e.data && e.data.size > 0) recordedChunks.push(e.data); };
      mediaRecorder.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        if (!recordedChunks.length) { enablePlaybackControls(false); return; }
        const type = mimeType || recordedChunks[0]?.type || "audio/webm";
        recordedBlob = new Blob(recordedChunks, { type });
        recordedObjectUrl = URL.createObjectURL(recordedBlob);
        enablePlaybackControls(true);
        setStatus(lang === "zh" ? "录音已保存，可播放、重置或下载。" : "Recording saved. You can play, reset, or download it.");
      };
      mediaRecorder.start(200); isRecording = true; setWaveform(true);
      recordSeconds = 0; if (recordTimer) recordTimer.textContent = "00:00";
      recordInterval = setInterval(() => { recordSeconds++; if (recordTimer) recordTimer.textContent = formatTime(recordSeconds); }, 1000);
      if (recordButton) { recordButton.querySelector("[data-zh]").textContent = "停止录音"; recordButton.querySelector("[data-en]").textContent = "Stop"; recordButton.classList.add("recording-active"); }
      setStatus(lang === "zh" ? "录音中，麦克风已启动。" : "Recording. Microphone is active.");
    } catch (err) {
      stream?.getTracks?.().forEach(t => t.stop());
      setStatus(lang === "zh" ? `麦克风不可用或权限被拒：${err.message}` : `Microphone unavailable or denied: ${err.message}`);
    }
  }
  function stopRecording() {
    const wasRecording = isRecording;
    if (mediaRecorder && mediaRecorder.state !== "inactive") mediaRecorder.stop();
    clearInterval(recordInterval); recordInterval = null; isRecording = false; setWaveform(false);
    if (recordButton) { recordButton.querySelector("[data-zh]").textContent = "开始录音"; recordButton.querySelector("[data-en]").textContent = "Record"; recordButton.classList.remove("recording-active"); }
    if (wasRecording) { const lang = document.documentElement.getAttribute("data-lang") || "zh"; setStatus(lang === "zh" ? "录音结束，正在整理音频…" : "Recording stopped. Preparing audio…"); }
  }
  function resetRecording() {
    stopRecording();
    recordedChunks = [];
    recordedBlob = null;
    if (recordedObjectUrl) {
      URL.revokeObjectURL(recordedObjectUrl);
      recordedObjectUrl = null;
    }
    recordSeconds = 0;
    if (recordTimer) recordTimer.textContent = "00:00";
    enablePlaybackControls(false);
    const lang = document.documentElement.getAttribute("data-lang") || "zh";
    setStatus(lang === "zh" ? "录音已重置，文字输入保留。" : "Recording reset. Text input kept.");
  }
  function playbackRecording() {
    if (!recordedObjectUrl) return;
    const audio = new Audio(recordedObjectUrl);
    audio.play().catch(e => setStatus("播放失败：" + e.message));
  }
  function downloadRecording() {
    if (!recordedBlob) return;
    const ext = recordedBlob.type.includes("mp4") ? "m4a" : "webm";
    const a = document.createElement("a");
    a.href = recordedObjectUrl;
    a.download = `interpretree-recording-${Date.now()}.${ext}`;
    a.click();
  }
  if (recordButton) {
    recordButton.addEventListener("click", () => {
      if (isRecording) stopRecording();
      else startRecording();
    });
  }
  if (playbackBtn)    playbackBtn.addEventListener("click", playbackRecording);
  if (resetRecordBtn) resetRecordBtn.addEventListener("click", resetRecording);
  if (downloadAudioBtn) downloadAudioBtn.addEventListener("click", downloadRecording);
  
  /* ═══════════════════════════════════════════════════════
     §7  录音转写（Web Speech API）
     ═══════════════════════════════════════════════════════ */
  let recognition = null;
  function startVoiceInput() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const lang = document.documentElement.getAttribute("data-lang") || "zh";
    if (!SpeechRecognition) {
      setStatus(lang === "zh" ? "此浏览器不支持转写，请直接输入文字。" : "Speech recognition not supported. Type your answer instead.");
      return;
    }
    if (!recognition) {
      recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.onresult = (e) => {
        const text = Array.from(e.results).map(r => r[0]?.transcript || "").join("").trim();
        if (chatInput) {
          const source = sourceText ? sourceText.textContent.trim() : "";
          chatInput.value = source && text ? [source, text].join("\n") : text;
        }
      };
      recognition.onend = () => {
        if (listenButton) listenButton.disabled = false;
        setStatus(lang === "zh" ? "转写结束，可发送给 AI 教练。" : "Transcription done. Send to AI coach.");
      };
      recognition.onerror = () => {
        if (listenButton) listenButton.disabled = false;
        setStatus(lang === "zh" ? "转写出错，可直接输入文字。" : "Transcription error. Type your answer.");
      };
    }
    const modeVal = chatMode ? chatMode.value : "zh-en";
    recognition.lang = (modeVal === "en-en" || modeVal === "en-zh") ? "en-US" : "zh-CN";
    if (listenButton) listenButton.disabled = true;
    setStatus(lang === "zh" ? "正在听你说话…" : "Listening…");
    try {
      recognition.start();
    } catch (err) {
      if (listenButton) listenButton.disabled = false;
      setStatus(lang === "zh" ? "转写已经在进行中，请稍等。" : "Transcription is already running. Please wait.");
    }
  }
  if (listenButton) listenButton.addEventListener("click", startVoiceInput);
  
  /* ═══════════════════════════════════════════════════════
     §8  AI 对话（Minimax / DeepSeek / Gemini → 本地 fallback）
     ═══════════════════════════════════════════════════════ */
  const messages = [];
  let latestAssistantText = "";
  function appendMessage(role, text) {
    if (!chatLog) return;
    const lang = document.documentElement.getAttribute("data-lang") || "zh";
    const roleLabel = role === "user" ? (lang === "zh" ? "学生" : "Student") : (lang === "zh" ? "AI 教练" : "AI Coach");
    const item = document.createElement("div");
    item.className = `ai-message ${role}`;
    const labelEl = document.createElement("span");
    labelEl.textContent = roleLabel;
    const paraEl = document.createElement("p");
    paraEl.textContent = text;
    item.appendChild(labelEl);
    item.appendChild(paraEl);
    chatLog.appendChild(item);
    chatLog.scrollTop = chatLog.scrollHeight;
  }
  function localCoachReply(content, mode) {
    const lang = document.documentElement.getAttribute("data-lang") || "zh";
    const isEN = mode.includes("en");
    const hasTime      = /three years|未来三年|next three years/i.test(content);
    const hasRealtime  = /real[- ]time feedback|实时反馈/i.test(content);
    const hasRole      = /play .*role|发挥.*作用/i.test(content);
    const score        = Math.min(76 + (hasTime ? 7 : 0) + (hasRealtime ? 6 : 0) + (hasRole ? 5 : 0), 94);
    if (/生成.*题|训练题|practice|generate/i.test(content)) {
      return lang === "zh"
        ? ["【本地演示题（无 API 时使用）】", "", isEN ? "源语：近年来，越来越多高校开始把 AI 工具纳入语言学习，但教师仍需帮助学生建立判断标准。" : "Source: In recent years, more universities have introduced AI tools into language learning, but teachers still need to help students build sound judgment.", "", "训练目标：保留时间范围、主体变化、转折关系；输出时避免逐词翻译，优先保证意义完整。"].join("\n")
        : ["[Local demo task \u2014 no API key]", "", isEN ? "Source: In recent years, more universities have introduced AI tools into language learning, but teachers still need to help students build sound judgment." : "Source (ZH): 近年来，越来越多高校开始把 AI 工具纳入语言学习，但教师仍需帮助学生建立判断标准。", "", "Training goal: retain time frame, subject shift, and contrast; avoid word-for-word, prioritise semantic completeness."].join("\n");
    }
    if (lang === "zh") {
      return [`总分：${score}/100`, "", "主要反馈：", hasTime ? "1. 时间范围保留较好。" : "1. 建议补充明确时间范围，例如【over the next three years】。", hasRealtime ? "2. 【实时反馈】术语稳定。" : "2. 【实时反馈】建议固定为 real-time feedback。", hasRole ? "3. 动词搭配自然。" : "3. 【发挥更重要作用】可译为 play a more important role。", "", "优化版本：", "Over the next three years, AI will play a more important role in education, especially in personalized learning and real-time feedback.", "", "下一题建议：继续练习【数字 + 限定词 + 抽象名词】的中英转换。"].join("\n");
    } else {
      return [`Score: ${score}/100`, "", "Feedback:", hasTime ? "1. Good \u2014 time span retained." : "1. Missing time span. Use: over the next three years.", hasRealtime ? "2. Terminology stable: real-time feedback." : "2. Fix: use real-time feedback.", hasRole ? "3. Natural verb choice." : "3. For \u53d1\u6325\u66f4\u91cd\u8981\u4f5c\u7528: play a more important role.", "", "Reference:", "Over the next three years, AI will play a more important role in education, especially in personalized learning and real-time feedback.", "", "Recommendation: practice numbers + quantifiers + abstract nouns in C\u2192E."].join("\n");
    }
  }
  let lastScore = Number(scoreDisplay?.textContent || 85) || 85;
  function updateScore(score) { const numeric = Math.max(0, Math.min(100, Number(score) || 0)); lastScore = numeric; if (scoreDisplay) scoreDisplay.textContent = String(numeric); if (scoreRing) scoreRing.style.background = `conic-gradient(var(--green) ${numeric}%, #e4ebe7 0)`; }
  function extractScore(text, fallback = lastScore) { const match = String(text || "").match(/(?:总分|Score)\s*[:：]?\s*(\d{1,3})(?:\s*\/\s*100)?/i); return match ? Math.max(0, Math.min(100, Number(match[1]))) : fallback; }
  
  function addHistory(mode, material, score, issue) { 
    if (!historyBody) return; 
    const row = document.createElement("tr"); 
    row.innerHTML = "<td></td><td></td><td></td><td></td>"; 
    row.children[0].textContent = mode; 
    row.children[1].textContent = material; 
    row.children[2].textContent = String(score); 
    row.children[3].textContent = issue; 
    historyBody.prepend(row); 
  }
  
  function buildCoachPayload(content, modeVal) {
    const source = sourceText ? sourceText.textContent.trim() : "";
    return ["你是一名源语重述与口译教练。请根据训练模式给出具体、可执行的反馈。", "输入格式约定：第一行是原文，第二行及以后是学生的口译或重述。若学生格式不完整，请先根据页面原文补全判断。", `训练模式：${modeVal}`, source ? `页面原文：${source}` : "", "学生提交：", content, "", "请返回：总分/100、主要遗漏或误译、表达优化、一个推荐版本、下一步练习建议。"].filter(Boolean).join("\n");
  }
  
  async function sendToCoach(text) {
    const content = (text || "").trim();
    const lang = document.documentElement.getAttribute("data-lang") || "zh";
    if (!content) { setStatus(lang === "zh" ? "请先填写：第一行原文，第二行你的口译/重述。" : "Please enter the source on line 1 and your rendition on line 2."); return; }
    appendMessage("user", content); messages.push({ role: "user", content });
    setStatus(lang === "zh" ? "AI 正在分析…" : "AI is analysing…"); setProviderStatus("Connecting…", "live");
    if (sendButton) sendButton.disabled = true; if (sendTranscriptBtn) sendTranscriptBtn.disabled = true;
    const modeVal = chatMode ? chatMode.value : "zh-en";
    const provider = document.getElementById("apiProviderSelect")?.value || "minimax";
    const customKey = document.getElementById("customApiKeyInput")?.value.trim() || "";

    if (provider !== "minimax" && !customKey) {
      alert(lang === "en" ? "Please enter your API Key!" : "请先输入对应模型的 API Key！");
      if (sendButton) sendButton.disabled = false;
      if (sendTranscriptBtn) sendTranscriptBtn.disabled = false;
      return;
    }

    const sourceTextContent = sourceText ? sourceText.textContent.trim() : "";
    
    try {
      let url = "";
      let headers = { "Content-Type": "application/json" };
      let body = {};

      switch (provider) {
        case "deepseek":
          url = "https://api.deepseek.com/v1/chat/completions";
          headers["Authorization"] = `Bearer ${customKey}`;
          body = {
            model: "deepseek-chat",
            messages: [{ role: "user", content: buildCoachPayload(content, modeVal) }],
            stream: false
          };
          break;

        case "gemini":
          url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${customKey}`;
          body = {
            contents: [{
              role: "user",
              parts: [{ text: buildCoachPayload(content, modeVal) }]
            }]
          };
          break;

        case "minimax":
        default:
          url = "/api/chat";
          body = {
            mode: modeVal,
            text: buildCoachPayload(content, modeVal),
            history: messages.slice(-8)
          };
          break;
      }

      const response = await fetch(url, { method: "POST", headers: headers, body: JSON.stringify(body) });
      const data = await response.json(); 
      if (!response.ok) throw new Error(data.detail || data.error || "AI 请求失败");

      if (provider === "deepseek") {
        latestAssistantText = data.choices[0].message.content;
      } else if (provider === "gemini") {
        latestAssistantText = data.candidates[0].content.parts[0].text;
      } else {
        latestAssistantText = data.reply || (lang === "zh" ? "已收到。" : "Received.");
      }

      appendMessage("assistant", latestAssistantText); 
      messages.push({ role: "assistant", content: latestAssistantText });
      
      const score = extractScore(latestAssistantText, Number(data.score) || 88); 
      updateScore(score); 
      addHistory(modeVal, provider === "minimax" ? "Minimax 反馈" : `${provider} 反馈`, score, lang === "zh" ? "查看反馈详情" : "See feedback"); 
      
      // 增加练习计数和成长值
      incrementPractice();
      
      // 保存到 Supabase
      savePracticeRecord(modeVal, sourceTextContent.slice(0, 200), score, lang === "zh" ? "查看反馈详情" : "See feedback", latestAssistantText.slice(0, 2000), provider);
      saveAIFeedback(modeVal, sourceTextContent, content.slice(0, 2000), latestAssistantText.slice(0, 2000), score, provider);
      
      setStatus(lang === "zh" ? `${provider} 反馈已生成，可点击朗读。` : `${provider} feedback ready. Click Read Aloud.`); 
      setProviderStatus(`${provider} live`, "live");

    } catch (error) {
      latestAssistantText = localCoachReply(content, modeVal); 
      const score = extractScore(latestAssistantText, 85); 
      updateScore(score);
      const note = lang === "zh" ? `\n\n提示：${provider} 请求未连通，当前为本地演示反馈。(${error.message})` : `\n\nNote: ${provider} unavailable, using local demo feedback. (${error.message})`;
      appendMessage("assistant", latestAssistantText + note); 
      messages.push({ role: "assistant", content: latestAssistantText }); 
      addHistory(modeVal, lang === "zh" ? "本地演示" : "Local demo", score, lang === "zh" ? "API 待配置" : "API missing"); 
      
      // 即使是 fallback 也增加练习计数
      incrementPractice();
      
      // 保存到 Supabase
      savePracticeRecord(modeVal, sourceTextContent.slice(0, 200), score, lang === "zh" ? "API 待配置" : "API missing", latestAssistantText.slice(0, 2000), "local-fallback");
      saveAIFeedback(modeVal, sourceTextContent, content.slice(0, 2000), latestAssistantText.slice(0, 2000), score, "local-fallback");
      
      setStatus(lang === "zh" ? "接口暂未连通，已自动切换为本地演示。" : "API unavailable \u2014 fallback to local demo."); 
      setProviderStatus("Local fallback");
    } finally { 
      if (sendButton) sendButton.disabled = false; 
      if (sendTranscriptBtn) sendTranscriptBtn.disabled = false; 
    }
  }
  
  if (sendButton) sendButton.addEventListener("click", () => sendToCoach(chatInput ? chatInput.value : ""));
  if (sendTranscriptBtn) sendTranscriptBtn.addEventListener("click", () => sendToCoach(chatInput ? chatInput.value : ""));
  if (chatInput) {
    chatInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) sendToCoach(chatInput.value);
    });
  }
  if (promptButton) {
    promptButton.addEventListener("click", () => {
      const lang = document.documentElement.getAttribute("data-lang") || "zh";
      sendToCoach(lang === "zh" ? "请根据我当前模式生成一道口译训练题，并说明训练目标。题材可以是教育科技或全球经济。" : "Please generate a practice interpreting task for my current mode. Explain the training goal. Topic: edtech or global economy.");
    });
  }
  
  /* ═══════════════════════════════════════════════════════
     §9  AI 朗读 + 暂停
     ═══════════════════════════════════════════════════════ */
  let ttsPaused = false;
  let ttsActive = false;
  function speakText(text, spkLang) {
    if (!window.speechSynthesis) { setStatus("此浏览器不支持语音合成。"); return; }
    window.speechSynthesis.cancel(); ttsPaused = false; ttsActive = true;
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = spkLang || ((/[\u4e00-\u9fff]/.test(text)) ? "zh-CN" : "en-US"); utter.rate = 0.92;
    utter.onend = () => { ttsActive = false; ttsPaused = false; updateTTSButtons(); };
    utter.onerror = () => { ttsActive = false; ttsPaused = false; updateTTSButtons(); };
    window.speechSynthesis.speak(utter); updateTTSButtons();
  }
  function updateTTSButtons() {
    if (speakButton)     speakButton.disabled     = ttsActive && !ttsPaused;
    if (stopSpeakButton) stopSpeakButton.disabled  = !ttsActive;
  }
  async function speakLatest() {
    const text = latestAssistantText || (document.documentElement.getAttribute("data-lang") === "zh" ? "请先发送一段口译内容，我会给你反馈。" : "Send an interpretation first \u2014 I'll give you feedback.");
    const lang = document.documentElement.getAttribute("data-lang") || "zh";
    setStatus(lang === "zh" ? "正在生成语音…" : "Generating speech…");
    if (speakButton) speakButton.disabled = true;
    try {
      const response = await fetch("/api/tts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || data.error || "TTS failed");
      const audio = new Audio(data.audioUrl); ttsActive = true;
      audio.onended = () => { ttsActive = false; ttsPaused = false; updateTTSButtons(); };
      await audio.play();
      setStatus(lang === "zh" ? "Minimax 语音播放中。" : "Playing Minimax speech.");
      updateTTSButtons();
      if (stopSpeakButton) { stopSpeakButton.onclick = () => { audio.pause(); ttsActive = false; ttsPaused = false; updateTTSButtons(); }; }
    } catch {
      speakText(text); setStatus(lang === "zh" ? "Minimax TTS 暂不可用，使用浏览器朗读。" : "Minimax TTS unavailable. Using browser speech.");
      if (stopSpeakButton) {
        stopSpeakButton.onclick = () => {
          if (ttsPaused) { window.speechSynthesis.resume(); ttsPaused = false; } else { window.speechSynthesis.pause(); ttsPaused = true; }
          const l = document.documentElement.getAttribute("data-lang") || "zh";
          stopSpeakButton.querySelector("[data-zh]").textContent = ttsPaused ? "继续朗读" : "暂停";
          stopSpeakButton.querySelector("[data-en]").textContent = ttsPaused ? "Resume" : "Pause";
        };
      }
      if (speakButton) speakButton.disabled = false;
    }
  }
  if (speakButton) speakButton.addEventListener("click", speakLatest);
  if (stopSpeakButton) { stopSpeakButton.addEventListener("click", () => { if (ttsActive) { window.speechSynthesis.cancel(); ttsActive = false; ttsPaused = false; updateTTSButtons(); } }); }
  
  /* ═══════════════════════════════════════════════════════
     §10  快捷任务按钮
     ═══════════════════════════════════════════════════════ */
  const quickTasks = {
    numbers: { mode: "zh-en", source: "到 2028 年，超过 60% 的高校课程将尝试引入 AI 辅助反馈，但教师仍需负责最终评价。", answer: "By 2028, more than 60% of university courses will try to introduce AI-assisted feedback, but teachers still need to be responsible for the final evaluation.", note: { zh: "已生成【数字与限定词专项】：重点保留 2028、60%、but 转折和 final evaluation。", en: "Loaded: Numbers & Quantifiers \u2014 retain 2028, 60%, contrast, and final evaluation." } },
    paraphrase: { mode: "zh-zh", source: "口译训练的关键并不是背诵原句，而是在短时间内抓住核心信息并重新组织表达。", answer: "口译练习重要的不是照着原句复述，而是快速提取重点，再用清楚自然的话重新说出来。", note: { zh: "已生成【源语重述专项】：练信息压缩、同义替换和逻辑重组。", en: "Loaded: Paraphrase \u2014 practise compression, synonyms, and logic restructuring." } },
    dialogue: { mode: "en-zh", source: "AI can provide immediate feedback, but students need repeated practice to turn suggestions into stable interpreting habits.", answer: "AI 可以提供即时反馈，但学生需要反复练习，才能把建议变成稳定的口译习惯。", note: { zh: "已生成【AI 对话陪练】：练转折关系和抽象名词。", en: "Loaded: AI Dialogue \u2014 contrast relations and abstract nouns." } }
  };
  let uploadedMaterialText = "";
  function loadQuickTask(task) {
    const item = quickTasks[task]; if (!item) return;
    const lang = document.documentElement.getAttribute("data-lang") || "zh";
    setMode(item.mode, { forcePrompt: true }); if (chatMode) chatMode.value = item.mode.replace("live-", "");
    const uploadedExcerpt = uploadedMaterialText.trim().slice(0, 300);
    if (uploadedExcerpt) {
      if (sourceText) sourceText.textContent = uploadedExcerpt; if (chatInput) chatInput.value = "";
      const taskName = item.note[lang] || item.note.zh;
      const prompt = lang === "zh" ? ["请根据我上传的材料切出一道口译/源语重述训练题。", `专项方向：${taskName}`, `训练模式：${item.mode}`, "材料前 300 字：", uploadedExcerpt, "请输出：原文片段、训练目标、建议作答格式。"].join("\n") : ["Create one interpreting/paraphrase practice item from my uploaded material.", `Focus: ${taskName}`, `Mode: ${item.mode}`, "First 300 characters of the material:", uploadedExcerpt, "Return: source segment, training goal, and suggested answer format."].join("\n");
      if (taskBuilderNote) taskBuilderNote.textContent = lang === "zh" ? "已把上传材料片段发送给 AI，请等待成题。" : "Uploaded material excerpt sent to AI for task generation.";
      sendToCoach(prompt);
    } else {
      if (sourceText) sourceText.textContent = item.source; if (chatInput) chatInput.value = [item.source, item.answer].join("\n");
      const note = item.note[lang] || item.note.zh; if (taskBuilderNote) taskBuilderNote.textContent = note; setStatus(note);
    }
    const practiceEl = document.querySelector("#practice"); if (practiceEl) practiceEl.scrollIntoView({ behavior: "smooth", block: "start" });
    setTimeout(() => { const coachEl = document.getElementById("coach"); if (coachEl) coachEl.scrollIntoView({ behavior: "smooth", block: "start" }); }, 100);
  }
  if (shuffleSourceBtn) shuffleSourceBtn.addEventListener("click", shuffleSource);
  $$("[data-quick-task]").forEach(btn => { btn.addEventListener("click", () => loadQuickTask(btn.dataset.quickTask)); });
  
  /* ═══════════════════════════════════════════════════════
     §11  材料上传
     ═══════════════════════════════════════════════════════ */
  if (uploadMaterialBtn && materialUpload) uploadMaterialBtn.addEventListener("click", () => materialUpload.click());
  if (materialUpload) {
    materialUpload.addEventListener("change", async (e) => {
      const file = e.target.files?.[0]; if (!file) return;
      const lang = document.documentElement.getAttribute("data-lang") || "zh";
      const modeVal = chatMode ? chatMode.value : "zh-en";
      
      // 音频/视频：加载为媒体播放
      if (file.type.startsWith("audio/") || file.type.startsWith("video/") || /\.(mp3|wav|m4a|mp4|mov)$/i.test(file.name)) {
        if (uploadedMediaAudio) { uploadedMediaAudio.pause(); URL.revokeObjectURL(uploadedMediaAudio.src); }
        uploadedMediaAudio = new Audio(URL.createObjectURL(file)); uploadedMediaAudio.playbackRate = sourceSpeed; uploadedMediaAudio.loop = sourceLooping;
        if (sourceSpeaking) { window.speechSynthesis.cancel(); sourceSpeaking = false; if (playSourceBtn) { playSourceBtn.querySelector("[data-zh]").textContent = "播放原文"; playSourceBtn.querySelector("[data-en]").textContent = "Play Source"; } }
        const msgZh = `已加载媒体：${file.name}。点击上方"播放原文"按钮即可播放（支持倍速与循环）。`; const msgEn = `Media loaded: ${file.name}. Click "Play Source" to listen.`;
        if (uploadStatus) uploadStatus.textContent = msgZh; if (uploadStatusEn) uploadStatusEn.textContent = msgEn;
        addHistory(lang === "zh" ? "上传材料" : "Upload", file.name, "-", lang === "zh" ? "已就绪" : "Ready"); setStatus(lang === "zh" ? msgZh : msgEn); return;
      }
      
      // Word 文档 (.docx): 使用 mammoth.js 解析 → Minimax 智能提取训练素材
      if (/\.docx?$/i.test(file.name) || file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
        const msgZh = "⏳ 正在解析 Word 文档：" + file.name + "..."; 
        const msgEn = "⏳ Parsing Word document: " + file.name + "...";
        if (uploadStatus) { uploadStatus.textContent = msgZh; uploadStatus.style.display = ""; }
        if (uploadStatusEn) { uploadStatusEn.textContent = msgEn; uploadStatusEn.style.display = ""; }
        setStatus(lang === "zh" ? msgZh : msgEn);
        
        try {
          const arrayBuffer = await file.arrayBuffer();
          let docText = "";
          
          setStatus(lang === "zh" ? "正在提取文档文本..." : "Extracting document text...");
          if (typeof mammoth !== "undefined" && typeof mammoth.extractRawText === "function") {
            try {
              const result = await mammoth.extractRawText({ arrayBuffer });
              docText = result.value || "";
            } catch (mmErr) {
              console.warn("Mammoth extractRawText failed, using fallback:", mmErr);
            }
          }
          
          if (!docText.trim()) {
            setStatus(lang === "zh" ? "正在用备用方式提取文本..." : "Using fallback extraction...");
            const zipData = new Uint8Array(arrayBuffer);
            const decoder = new TextDecoder("utf-8");
            const raw = decoder.decode(zipData);
            const tMatches = [];
            const regex = /<w:t[^>]*>([^<]*)<\/w:t>/g;
            let m;
            while ((m = regex.exec(raw)) !== null) {
              if (m[1]) tMatches.push(m[1]);
            }
            docText = tMatches.join("");
          }
          
          if (!docText.trim()) {
            throw new Error("文档无法提取文本，请尝试另存为 .txt 后上传。");
          }
          
          uploadedMaterialText = docText.replace(/\s+/g, " ").trim();
          
          setStatus(lang === "zh" ? "正在用 AI 智能解析文档内容..." : "Processing with AI...");
          if (uploadStatus) uploadStatus.textContent = lang === "zh" 
            ? "⏳ 已提取 " + uploadedMaterialText.length + " 字，正在 AI 智能分段..." 
            : "⏳ Extracted " + uploadedMaterialText.length + " chars. AI parsing...";
          
          const parsePrompt = lang === "zh"
            ? ["请严格按以下规则从文档提取口译训练素材：", "1. 提取3-5段原文句子，每段2-4句话", "2. 优先包含数字、专有名词、逻辑转折的句子", "3. 禁止输出任何标题、序号、说明、提示语、格式标记", "4. 只输出原文句子本身，段落之间用一个空行分隔", "5. 禁止输出引导语如 以下是 为您提取 训练素材", "", uploadedMaterialText.slice(0, 6000)].join("\n")
            : ["Extract source text segments for interpreting practice. Rules:", "1. Output ONLY the source sentences themselves", "2. NO titles, NO numbers, NO meta text", "3. Separate segments with a single blank line", "", uploadedMaterialText.slice(0, 6000)].join("\n");
          
          try {
            const response = await fetch("/api/chat", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ mode: modeVal, text: parsePrompt })
            });
            const data = await response.json();
            
            if (response.ok && data.reply && data.reply.trim()) {
              let parsed = data.reply.trim();
              // 清洗 AI 可能输出的提示语、标题、序号、格式标记
              parsed = parsed
                .replace(/\*{1,3}\s*训练素材[^*]*\*{1,3}/gi, "")    // **训练素材 (zh-en 模式)**
                .replace(/\*{1,3}[^*]*(?:模式|mode|素材|segment)[^*]*\*{1,3}/gi, "")
                .replace(/^(以下是|以下为|为您提取|为您整理|我从文档中|根据文档|我已为您|按照要求)[^\n]*\n/gim, "")
                .replace(/^(Here are|I have extracted|I extracted|Below are|The following)[^\n]*\n/gim, "")
                .replace(/^\d+[\.\、\)]\s*\n/gm, "")                   // 1. 2. 等空序号
                .replace(/^[-*•]\s*\n/gm, "")                           // - * • 等空列表
                .replace(/^#{1,3}\s.*\n/gm, "")                         // ### 标题
                .replace(/\n{3,}/g, "\n\n")                             // 合并多余空行
                .trim();
              
              let paragraphs = parsed.split(/\n{2,}/)
                .map(p => p.trim())
                .filter(p => p.length > 15 && !/^(以下是|为您|我从|根据|按照|已为|训练素材|以下为)/.test(p));
              
              if (paragraphs.length > 0 && sourceText) {
                sourceText.textContent = paragraphs[0].trim();
              }
              uploadedMaterialText = parsed;
              
              const count = paragraphs.length;
              const msgZh = "✅ AI 已解析出 " + count + " 段训练素材，已载入原文材料区！";
              const msgEn = "✅ AI extracted " + count + " segments. Loaded into source material!";
              if (uploadStatus) uploadStatus.textContent = msgZh;
              if (uploadStatusEn) uploadStatusEn.textContent = msgEn;
              setStatus(lang === "zh" ? msgZh : msgEn);
              addHistory(lang === "zh" ? "上传Word" : "Upload Word", file.name, "-", 
                lang === "zh" ? "智能解析 " + count + " 段" : "Parsed " + count + " segs");
            } else {
              throw new Error(data.detail || data.error || "AI returned empty result");
            }
          } catch (apiErr) {
            const excerpt = uploadedMaterialText.slice(0, 500);
            if (sourceText && excerpt) sourceText.textContent = excerpt;
            const msgZh = "⚠️ 已提取 " + uploadedMaterialText.length + " 字，AI 解析暂不可用，显示前 500 字。";
            const msgEn = "⚠️ Extracted " + uploadedMaterialText.length + " chars. AI parse failed. Showing first 500.";
            if (uploadStatus) uploadStatus.textContent = msgZh;
            if (uploadStatusEn) uploadStatusEn.textContent = msgEn;
            setStatus(lang === "zh" ? msgZh : msgEn);
            addHistory(lang === "zh" ? "上传Word" : "Upload Word", file.name, "-", "文档已提取");
          }
        } catch (parseErr) {
          const msgZh = "❌ \u89e3\u6790\u5931\u8d25\uff1a" + parseErr.message;
          const msgEn = "❌ Parse failed: " + parseErr.message;
          if (uploadStatus) uploadStatus.textContent = msgZh;
          if (uploadStatusEn) uploadStatusEn.textContent = msgEn;
          setStatus(lang === "zh" ? msgZh : msgEn);
          console.error("Word doc parse error:", parseErr);
        }
        return;
      }
      
      // 纯文本文件
      const textLike = file.type.startsWith("text/") || /\.(txt|md|csv|tsv|srt|vtt)$/i.test(file.name);
      uploadedMaterialText = textLike ? (await file.text()).replace(/\s+/g, " ").trim() : `${file.name} (${file.type || "binary file"})`;
      const msgZh = textLike ? `已读取：${file.name}。快捷任务会优先根据文件内容成题。` : `已选择：${file.name}。`; const msgEn = textLike ? `Loaded: ${file.name}. Quick tasks will use the file text first.` : `Selected: ${file.name}.`;
      if (uploadStatus) uploadStatus.textContent = msgZh; if (uploadStatusEn) uploadStatusEn.textContent = msgEn;
      addHistory(lang === "zh" ? "上传材料" : "Upload", file.name, "-", lang === "zh" ? "可生成训练题" : "Ready for task generation"); setStatus(lang === "zh" ? msgZh : msgEn);
    });
  }
  
  /* ═══════════════════════════════════════════════════════
     §12  导出反思报告
     ═══════════════════════════════════════════════════════ */
  function collectHistorySummary() { if (!historyBody) return ""; return Array.from(historyBody.querySelectorAll("tr")).slice(0, 8).map(row => Array.from(row.children).map(cell => cell.textContent.trim().replace(/\s+/g, " ")).join(" | ")).join("\n"); }
  function localReflectionReport(lang) {
    const history = collectHistorySummary() || (lang === "zh" ? "暂无历史记录" : "No history yet");
    return lang === "zh" ? ["反思报告摘要", "当前训练模式：" + currentMode, "最近得分：" + lastScore + "/100", `树等级：Lv.${treeLevel} (${getTreeLevelName(treeLevel, "zh")})`, `累计练习：${practiceCount} 次`, "最近训练记录：", history, "", "本次表现建议：继续把第一行原文和第二行口译分开提交，重点检查数字、限定词、转折关系和术语一致性。"].join("\n") : ["Reflection Report Summary", "Current mode: " + currentMode, "Latest score: " + lastScore + "/100", `Tree level: Lv.${treeLevel} (${getTreeLevelName(treeLevel, "en")})`, `Total practices: ${practiceCount}`, "Recent sessions:", history, "", "Recommendation: keep submitting line 1 as source and line 2 as your rendition. Focus on numbers, qualifiers, contrast, and terminology consistency before re-recording."].join("\n");
  }
  if (exportReportButton) {
    exportReportButton.addEventListener("click", async () => {
      const lang = document.documentElement.getAttribute("data-lang") || "zh";
      const prompt = ["请为一次口译/源语重述训练生成个性化反思报告。", "不要输出固定模板，要根据下面数据总结表现、问题和下一步训练。", "当前训练模式：" + currentMode, "最近得分：" + lastScore + "/100", `树等级：Lv.${treeLevel}`, `累计练习：${practiceCount} 次`, "历史记录：", collectHistorySummary() || "暂无", "最近 AI 反馈：", latestAssistantText || "暂无"].join("\n");
      exportReportButton.disabled = true; setStatus(lang === "zh" ? "正在生成个性化反思报告…" : "Generating a personalised reflection report…");
      try {
        const response = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode: currentMode, text: prompt, history: messages.slice(-6) }) });
        const data = await response.json(); if (!response.ok) throw new Error(data.detail || data.error || "报告生成失败");
        latestAssistantText = data.reply || localReflectionReport(lang); appendMessage("assistant", latestAssistantText); messages.push({ role: "assistant", content: latestAssistantText });
        setStatus(lang === "zh" ? "已生成个性化反思报告，可朗读或复制。" : "Personalised reflection report generated. Read aloud or copy."); setProviderStatus("Minimax live", "live");
      } catch (error) {
        latestAssistantText = localReflectionReport(lang) + (lang === "zh" ? `\n\n提示：AI 报告接口暂不可用，当前为本地报告。${error.message}` : `\n\nNote: AI report unavailable, showing a local report. ${error.message}`); appendMessage("assistant", latestAssistantText);
        setStatus(lang === "zh" ? "AI 报告暂不可用，已生成本地个性化报告。" : "AI report unavailable; local personalised report generated."); setProviderStatus("Local fallback");
      } finally { exportReportButton.disabled = false; const coachEl = document.querySelector("#coach"); if (coachEl) coachEl.scrollIntoView({ behavior: "smooth", block: "start" }); }
    });
  }
  
  /* ═══════════════════════════════════════════════════════
     §13  "再练一遍"按钮
     ═══════════════════════════════════════════════════════ */
  if (rePracticeBtn) {
    rePracticeBtn.addEventListener("click", () => {
      resetRecording();
      if (chatInput) chatInput.value = "";
      const practiceEl = document.querySelector("#practice");
      if (practiceEl) practiceEl.scrollIntoView({ behavior: "smooth", block: "start" });
      const lang = document.documentElement.getAttribute("data-lang") || "zh";
      setStatus(lang === "zh" ? "已重置，开始新一轮练习。" : "Reset. Start a new round.");
    });
  }
  
  /* ═══════════════════════════════════════════════════════
     §14  侧栏导航高亮
     ═══════════════════════════════════════════════════════ */
  const navLinks = $$(".nav a");
  
  function updateNavActive() {
    const sections = ["dashboard", "practice", "coach", "feedback", "materials", "profile"];
    let current = "dashboard";
    for (const id of sections) {
      const el = document.getElementById(id);
      if (el && el.getBoundingClientRect().top <= 120) current = id;
    }
    navLinks.forEach(a => {
      a.classList.toggle("active", a.getAttribute("href") === "#" + current);
    });
  }
  window.addEventListener("scroll", updateNavActive, { passive: true });
  
  navLinks.forEach(link => {
    link.addEventListener("click", (e) => {
      const href = link.getAttribute("href");
      if (href && href.startsWith("#")) {
        e.preventDefault();
        const targetId = href.substring(1);
        const targetEl = document.getElementById(targetId);
        if (targetEl) {
          targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
          navLinks.forEach(a => a.remove("active"));
          link.classList.add("active");
        }
      }
    });
  });

  /* ═══════════════════════════════════════════════════════
     §15  Language Picker
     ═══════════════════════════════════════════════════════ */
  const LP_LANGUAGES = [
    { id: "zh",    name: "中文（简体）",         nameEn: "Chinese (Simplified)",  flag: "中", group: "recent" },
    { id: "en",    name: "英语",                   nameEn: "English",             flag: "EN", group: "recent" },
  ];
  function lpResolveMode(srcId, tgtId) {
    const isZh  = (id) => id === "zh" || id === "zh-tw";
    const isEn  = (id) => id === "en";
    if (isZh(srcId) && isEn(tgtId)) return "zh-en";
    if (isEn(srcId) && isZh(tgtId)) return "en-zh";
    if (isZh(srcId) && isZh(tgtId)) return "zh-zh";
    if (isEn(srcId) && isEn(tgtId)) return "en-en";
    if (isZh(srcId)) return "zh-en";
    if (isZh(tgtId)) return "en-zh";
    return "en-en";
  }
  let lpSourceId = "zh";
  let lpTargetId = "en";
  const lpSourceBtn       = $("lpSourceBtn");
  const lpTargetBtn       = $("lpTargetBtn");
  const lpSourceDropdown  = $("lpSourceDropdown");
  const lpTargetDropdown  = $("lpTargetDropdown");
  const lpSourceList      = $("lpSourceList");
  const lpTargetList      = $("lpTargetList");
  const lpSourceSearch    = $("lpSourceSearch");
  const lpTargetSearch    = $("lpTargetSearch");
  const lpSourceFlag      = $("lpSourceFlag");
  const lpTargetFlag      = $("lpTargetFlag");
  const lpSourceLabel     = $("lpSourceLabel");
  const lpTargetLabel     = $("lpTargetLabel");
  const lpSwapBtn         = $("lpSwapBtn");
  
  function lpRenderList(listEl, selectedId, searchVal, onSelect) {
    if (!listEl) return;
    listEl.innerHTML = "";
    const uiLang  = document.documentElement.getAttribute("data-lang") || "zh";
    const q       = (searchVal || "").trim().toLowerCase();
    const filtered = LP_LANGUAGES.filter(l => {
      if (!q) return true;
      return l.name.toLowerCase().includes(q) || l.nameEn.toLowerCase().includes(q) || l.id.toLowerCase().includes(q);
    });
    const groups = q ? [{ label: null, items: filtered }] : [
      { label: uiLang === "zh" ? "最近使用的语言" : "Recently used", items: filtered.filter(l => l.group === "recent") },
      { label: uiLang === "zh" ? "所有语言"       : "All languages",  items: filtered.filter(l => l.group === "all") },
    ];
    groups.forEach(({ label, items }) => {
      if (!items.length) return;
      if (label) {
        const gl = document.createElement("div");
        gl.className = "lp-group-label";
        gl.textContent = label;
        listEl.appendChild(gl);
      }
      items.forEach(lang => {
        const btn = document.createElement("button");
        btn.className = "lp-option" + (lang.id === selectedId ? " selected" : "");
        btn.type = "button";
        btn.innerHTML = `<span class="lp-option-flag">${lang.flag}</span><span class="lp-option-name">${uiLang === "zh" ? lang.name : lang.nameEn}</span><span class="lp-option-check">\u2713</span>`;
        btn.addEventListener("click", () => onSelect(lang));
        listEl.appendChild(btn);
      });
    });
    if (!listEl.children.length) {
      const empty = document.createElement("div");
      empty.className = "lp-group-label";
      empty.textContent = uiLang === "zh" ? "没有匹配的语言" : "No languages found";
      listEl.appendChild(empty);
    }
  }
  function lpUpdateTrigger(which) {
    const id       = which === "source" ? lpSourceId : lpTargetId;
    const flagEl   = which === "source" ? lpSourceFlag  : lpTargetFlag;
    const labelEl  = which === "source" ? lpSourceLabel : lpTargetLabel;
    const lang     = LP_LANGUAGES.find(l => l.id === id) || LP_LANGUAGES[0];
    const uiLang   = document.documentElement.getAttribute("data-lang") || "zh";
    if (flagEl)  flagEl.textContent  = lang.flag;
    if (labelEl) labelEl.textContent = uiLang === "zh" ? lang.name : lang.nameEn;
  }
  function lpOpenDropdown(which) {
    const dropdown = which === "source" ? lpSourceDropdown : lpTargetDropdown;
    const listEl   = which === "source" ? lpSourceList     : lpTargetList;
    const searchEl = which === "source" ? lpSourceSearch   : lpTargetSearch;
    const trigBtn  = which === "source" ? lpSourceBtn      : lpTargetBtn;
    const selectedId = which === "source" ? lpSourceId : lpTargetId;
    lpCloseDropdown(which === "source" ? "target" : "source");
    if (!dropdown) return;
    if (dropdown.classList.contains("open")) { lpCloseDropdown(which); return; }
    dropdown.classList.add("open");
    if (trigBtn) trigBtn.setAttribute("aria-expanded", "true");
    if (searchEl) { searchEl.value = ""; searchEl.focus(); }
    lpRenderList(listEl, selectedId, "", (lang) => lpSelectLang(which, lang));
  }
  function lpCloseDropdown(which) {
    const dropdown = which === "source" ? lpSourceDropdown : lpTargetDropdown;
    const trigBtn  = which === "source" ? lpSourceBtn      : lpTargetBtn;
    if (dropdown) dropdown.classList.remove("open");
    if (trigBtn)  trigBtn.setAttribute("aria-expanded", "false");
  }
  function lpSelectLang(which, lang) {
    if (which === "source") lpSourceId = lang.id;
    else                    lpTargetId = lang.id;
    lpUpdateTrigger(which);
    lpCloseDropdown(which);
    const modeKey = lpResolveMode(lpSourceId, lpTargetId);
    setMode(modeKey);
    if (chatMode) chatMode.value = modeKey.replace("live-", "");
    const uiLang = document.documentElement.getAttribute("data-lang") || "zh";
    const srcLang = LP_LANGUAGES.find(l => l.id === lpSourceId);
    const tgtLang = LP_LANGUAGES.find(l => l.id === lpTargetId);
    const srcName = srcLang ? (uiLang === "zh" ? srcLang.name : srcLang.nameEn) : lpSourceId;
    const tgtName = tgtLang ? (uiLang === "zh" ? tgtLang.name : tgtLang.nameEn) : lpTargetId;
    setStatus(uiLang === "zh" ? `已切换训练方向：${srcName} \u2192 ${tgtName}` : `Training direction: ${srcName} \u2192 ${tgtName}`);
  }
  function lpSwap() {
    const tmp   = lpSourceId; lpSourceId  = lpTargetId; lpTargetId  = tmp;
    lpUpdateTrigger("source"); lpUpdateTrigger("target");
    const modeKey = lpResolveMode(lpSourceId, lpTargetId);
    setMode(modeKey);
    const uiLang = document.documentElement.getAttribute("data-lang") || "zh";
    setStatus(uiLang === "zh" ? "语言方向已互换。" : "Languages swapped.");
  }
  if (lpSourceSearch) { lpSourceSearch.addEventListener("input", () => { lpRenderList(lpSourceList, lpSourceId, lpSourceSearch.value, (lang) => lpSelectLang("source", lang)); }); }
  if (lpTargetSearch) { lpTargetSearch.addEventListener("input", () => { lpRenderList(lpTargetList, lpTargetId, lpTargetSearch.value, (lang) => lpSelectLang("target", lang)); }); }
  if (lpSourceBtn) lpSourceBtn.addEventListener("click", (e) => { e.stopPropagation(); lpOpenDropdown("source"); });
  if (lpTargetBtn) lpTargetBtn.addEventListener("click", (e) => { e.stopPropagation(); lpOpenDropdown("target"); });
  if (lpSwapBtn)   lpSwapBtn.addEventListener("click",   (e) => { e.stopPropagation(); lpSwap(); });
  
  document.addEventListener("click", (e) => {
    const picker = document.getElementById("langPicker");
    if (picker && !picker.contains(e.target)) {
      lpCloseDropdown("source"); lpCloseDropdown("target");
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { lpCloseDropdown("source"); lpCloseDropdown("target"); }
  });
  lpUpdateTrigger("source");
  lpUpdateTrigger("target");
  
  /* ═══════════════════════════════════════════════════════
     §16  智能今日练习（基于 Supabase 数据增强版）
     ═══════════════════════════════════════════════════════ */
  function initSmartTodayExercise() {
    let userStats = JSON.parse(localStorage.getItem("interpretree_user_stats")) || {
      abilityProfile: { completeness: 70, accuracy: 70, fluency: 70, delivery: 70, terminology: 70 },
      todayExercises: [],
      lastExerciseDate: ""
    };

    const todayStr = new Date().toISOString().split('T')[0];
    
    // 优先从 Supabase 加载
    loadTodayExercise().then((cloudData) => {
      if (cloudData && cloudData.length > 0) {
        renderTodayCard(cloudData[0]);
        return;
      }
      
      // 检查本地缓存
      if (userStats.lastExerciseDate === todayStr && userStats.todayExercises.length > 0) {
        renderTodayCard(userStats.todayExercises[0]);
        return;
      }
      
      // 生成新的今日推荐
      generateTodayExercise(userStats, todayStr);
    }).catch(() => {
      // Supabase 不可用时回退到本地
      if (userStats.lastExerciseDate === todayStr && userStats.todayExercises.length > 0) {
        renderTodayCard(userStats.todayExercises[0]);
        return;
      }
      generateTodayExercise(userStats, todayStr);
    });
  }
  
  function generateTodayExercise(userStats, todayStr) {
    const lang = document.documentElement.getAttribute("data-lang") || "zh";
    const profile = userStats.abilityProfile;
    
    // 综合考虑树等级和练习次数
    let weakestSkill = "completeness";
    let minScore = 101; 
    for (let skill in profile) {
      if (profile[skill] < minScore) {
        minScore = profile[skill];
        weakestSkill = skill;
      }
    }

    let recommendedMode = "zh-zh";
    let reasonZh = `📢 系统分析画像发现，您的【信息完整度】能力有待巩固（当前${minScore}分）。当前树等级 Lv.${treeLevel}，累计练习 ${practiceCount} 次。今日特为你挑选了契合该维度的专项突破语料：`;
    let reasonEn = `📢 Analysis indicates weak Information Completeness (score: ${minScore}). Tree Lv.${treeLevel}, total practices: ${practiceCount}. Today's target drill:`;

    if (weakestSkill === "accuracy") {
      recommendedMode = "zh-en";
      reasonZh = `📢 系统分析画像发现，您的【语义准确度】出现波动（当前${minScore}分）。当前树等级 Lv.${treeLevel}，累计练习 ${practiceCount} 次。今日建议通过该语料进行强化：`;
      reasonEn = `📢 Accuracy variance detected (score: ${minScore}). Tree Lv.${treeLevel}. Recommended drill:`;
    } else if (weakestSkill === "fluency") {
      recommendedMode = "en-en";
      reasonZh = `📢 系统分析画像发现，您的【表达自然度】得分较低（当前${minScore}分）。当前树等级 Lv.${treeLevel}，今日重点突破输出流畅度：`;
      reasonEn = `📢 Fluency needs work (score: ${minScore}). Tree Lv.${treeLevel}. Targeted output flow drill:`;
    } else if (weakestSkill === "delivery") {
      recommendedMode = "zh-en";
      reasonZh = `📢 系统分析画像发现，您的【口语流畅度】有待提高（当前${minScore}分）。当前树等级 Lv.${treeLevel}，今日推荐突破表达节奏语料：`;
      reasonEn = `📢 Delivery fluency is low (score: ${minScore}). Tree Lv.${treeLevel}. Speech rhythm drill:`;
    } else if (weakestSkill === "terminology") {
      recommendedMode = "en-zh";
      reasonZh = `📢 系统分析画像发现，您的【术语稳定性】有待提高（当前${minScore}分）。当前树等级 Lv.${treeLevel}，今日推荐突破中英差异转化语料：`;
      reasonEn = `📢 Terminology consistency needs practice (score: ${minScore}). Tree Lv.${treeLevel}. Terminology drill:`;
    }

    let selectedText = "当前由于国际局势变化，供应链的稳定性成为了各大跨国企业最核心的考量指标。";
    const pool = modeSourcePools[recommendedMode] || modeSourcePools["zh-en"];
    if (pool && pool.length > 0) {
      selectedText = pool[Math.floor(Math.random() * pool.length)];
    }

    const todayTask = {
      mode: recommendedMode,
      text: selectedText,
      reasonZh: reasonZh,
      reasonEn: reasonEn,
      treeLevel: treeLevel,
      practiceCount: practiceCount,
      weakSkill: weakestSkill,
      weakScore: minScore
    };
    
    // 保存到本地
    userStats.todayExercises = [todayTask];
    userStats.lastExerciseDate = todayStr;
    localStorage.setItem("interpretree_user_stats", JSON.stringify(userStats));
    
    // 保存到 Supabase
    saveTodayExercise([todayTask]);

    renderTodayCard(todayTask);
  }

  function renderTodayCard(task) {
    const textEl = document.getElementById("todayExerciseText");
    const btnEl = document.getElementById("acceptTodayTaskBtn");
    if (!textEl) return;

    const isEn = document.documentElement.getAttribute("data-lang") === "en";
    textEl.textContent = (isEn ? task.reasonEn : task.reasonZh) + ` "${task.text}"`;

    if (btnEl) {
      btnEl.onclick = () => {
        if (typeof setMode === "function") setMode(task.mode);
        const sourceTextEl = document.getElementById("sourceText");
        const chatInputEl = document.getElementById("aiChatInput");
        if (sourceTextEl) sourceTextEl.textContent = task.text;
        if (chatInputEl) chatInputEl.value = `[今日弱项突围特训] 我已准备好对以下材料进行练习：\n${task.text}`;
        window.scrollTo({ top: 0, behavior: "smooth" });
      };
    }
  }

  initSmartTodayExercise();
  
  /* ═══════════════════════════════════════════════════════
     §17  初始化
     ═══════════════════════════════════════════════════════ */
  (function init() {
    setMode("zh-en");
    enablePlaybackControls(false);
    updateTTSButtons();
    updateTreeLevelUI();
    setProviderStatus("API ready");
    updateScore(lastScore);
    updateAbilityUI();
    if (chatInput && !chatInput.value.trim()) chatInput.value = defaultInputForMode(currentMode);
    if (sourceText && !sourceText.textContent.trim()) sourceText.textContent = currentSourceForMode(currentMode);
  })();

}); // DOMContentLoaded 闭合

/* ── 点击任务生成按钮后滚动到 AI 教练区 ── */
document.querySelectorAll('[data-quick-task]').forEach(taskBtn => {
  taskBtn.addEventListener('click', () => {
    setTimeout(() => {
      const coachSection = document.getElementById('coach');
      if (coachSection) {
        coachSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 100);
  });
});
