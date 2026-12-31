using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace Hinomori
{
    /// <summary>
    /// Customizable touch controls: left virtual stick (movement) + right action
    /// buttons (light/heavy/block-parry/dodge). Button size & position are saved
    /// per-device via PlayerPrefs. Works alongside optional gamepad via InputSystem.
    ///
    /// ORIGINAL prototype. No Ghost of Tsushima / Sony / Sucker Punch content.
    /// </summary>
    public class TouchControls : MonoBehaviour
    {
        [Header("References")]
        [SerializeField] private PlayerCombat playerCombat;
        [SerializeField] private PlayerStance playerStance;
        [SerializeField] private RectTransform rootPanel;
        [SerializeField] private RectTransform stickBase;
        [SerializeField] private RectTransform stickKnob;
        [SerializeField] private RectTransform leftZone;
        [SerializeField] private RectTransform rightZone;

        [Header("Buttons (drag to reposition, resize via Inspector)")]
        [SerializeField] private RectTransform btnLight;
        [SerializeField] private RectTransform btnHeavy;
        [SerializeField] private RectTransform btnBlock;
        [SerializeField] private RectTransform btnDodge;
        [SerializeField] private RectTransform btnStance;

        [Header("Settings")]
        [SerializeField] private float stickRange = 0.5f;
        [SerializeField] private float deadzone = 0.12f;

        private Vector2 _stickOrigin;
        private Vector2 _stickVector;
        private int _stickPointerId = -1;
        private bool _stickActive;

        private void Awake()
        {
            if (playerCombat == null) playerCombat = FindObjectOfType<PlayerCombat>();
            if (playerStance == null) playerStance = FindObjectOfType<PlayerStance>();
            LoadLayout();
        }

        private void Update()
        {
            if (_stickActive)
            {
                UpdateStick();
                playerCombat.MoveInput = _stickVector;
            }
            else
            {
                playerCombat.MoveInput = Vector2.zero;
            }
        }

        // ---- Virtual stick ----

        public void OnStickPointerDown(int pointerId)
        {
            _stickPointerId = pointerId;
            _stickActive = true;
            _stickOrigin = stickBase.position;
            UpdateStick();
        }

        public void OnStickPointerMove(int pointerId, Vector2 pos)
        {
            if (pointerId != _stickPointerId || !_stickActive) return;
            Vector2 delta = pos - _stickOrigin;
            float dist = delta.magnitude;
            if (dist > stickRange)
            {
                delta = delta.normalized * stickRange;
            }
            stickKnob.anchoredPosition = delta;
            _stickVector = delta;
            if (_stickVector.magnitude < deadzone) _stickVector = Vector2.zero;
            else _stickVector /= Mathf.Max(0.001f, stickRange);
        }

        public void OnStickPointerUp(int pointerId)
        {
            if (pointerId != _stickPointerId) return;
            _stickActive = false;
            _stickPointerId = -1;
            _stickVector = Vector2.zero;
            stickKnob.anchoredPosition = Vector2.zero;
            playerCombat.MoveInput = Vector2.zero;
        }

        // ---- Action buttons ----

        public void PressLight() => playerCombat.LightPressed = true;
        public void PressHeavy() => playerCombat.HeavyPressed = true;
        public void PressBlock() => playerCombat.BlockPressed = true;
        public void PressDodge() => playerCombat.DodgePressed = true;

        public void PressStance()
        {
            if (playerStance != null) playerStance.CycleToNext();
        }

        // ---- Persistence of button layout ----

        public void SaveLayout()
        {
            SaveRect(btnLight, "btnLight");
            SaveRect(btnHeavy, "btnHeavy");
            SaveRect(btnBlock, "btnBlock");
            SaveRect(btnDodge, "btnDodge");
            SaveRect(btnStance, "btnStance");
        }

        public void ResetLayout()
        {
            PlayerPrefs.DeleteKey("hinomori_btnLight");
            PlayerPrefs.DeleteKey("hinomori_btnHeavy");
            PlayerPrefs.DeleteKey("hinomori_btnBlock");
            PlayerPrefs.DeleteKey("hinomori_btnDodge");
            PlayerPrefs.DeleteKey("hinomori_btnStance");
            LoadLayout();
        }

        private void LoadLayout()
        {
            LoadRect(btnLight, "btnLight");
            LoadRect(btnHeavy, "btnHeavy");
            LoadRect(btnBlock, "btnBlock");
            LoadRect(btnDodge, "btnDodge");
            LoadRect(btnStance, "btnStance");
        }

        private void SaveRect(RectTransform rt, string key)
        {
            if (rt == null) return;
            PlayerPrefs.SetFloat(key + "_x", rt.anchoredPosition.x);
            PlayerPrefs.SetFloat(key + "_y", rt.anchoredPosition.y);
            PlayerPrefs.SetFloat(key + "_sx", rt.localScale.x);
            PlayerPrefs.SetFloat(key + "_sy", rt.localScale.y);
        }

        private void LoadRect(RectTransform rt, string key)
        {
            if (rt == null) return;
            if (!PlayerPrefs.HasKey(key + "_x")) return;
            rt.anchoredPosition = new Vector2(
                PlayerPrefs.GetFloat(key + "_x"),
                PlayerPrefs.GetFloat(key + "_y"));
            rt.localScale = new Vector2(
                PlayerPrefs.GetFloat(key + "_sx", 1f),
                PlayerPrefs.GetFloat(key + "_sy", 1f));
        }

        private void UpdateStick()
        {
            // clamp handled in OnStickPointerMove
        }
    }
}
