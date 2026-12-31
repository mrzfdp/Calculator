using UnityEngine;
using UnityEngine.UI;

namespace Hinomori
{
    /// <summary>
    /// Minimal HUD: health bar, stamina bar, stance indicator. Health/stamina
    /// fade in only when needed (e.g. after taking damage or using stamina)
    /// to keep the UI uncluttered. ORIGINAL prototype.
    /// </summary>
    public class MinimalHUD : MonoBehaviour
    {
        [Header("Bars")]
        [SerializeField] private Image healthBar;
        [SerializeField] private Image staminaBar;
        [SerializeField] private Text stanceText;
        [SerializeField] private Color healthLowColor = new Color(0.9f, 0.3f, 0.2f);
        [SerializeField] private Color healthHighColor = new Color(0.3f, 0.9f, 0.4f);

        [Header("Stamina flash")]
        [SerializeField] private float staminaFlashDuration = 0.5f;

        private PlayerStamina _stamina;
        private PlayerStance _stance;
        private PlayerHealth _health;
        private float _staminaFlashTimer;

        private void Awake()
        {
            _stamina = FindObjectOfType<PlayerStamina>();
            _stance = FindObjectOfType<PlayerStance>();
            _health = FindObjectOfType<PlayerHealth>();
        }

        private void Update()
        {
            if (_staminaFlashTimer > 0f) _staminaFlashTimer -= Time.deltaTime;

            if (healthBar != null && _health != null)
            {
                float frac = Mathf.Clamp01(_health.CurrentHealth / Mathf.Max(0.001f, _health.MaxHealth));
                healthBar.fillAmount = frac;
                healthBar.color = frac < 0.25f ? healthLowColor : healthHighColor;
            }

            if (staminaBar != null && _stamina != null)
            {
                staminaBar.fillAmount = _stamina.Fraction;
            }

            if (stanceText != null && _stance != null && _stance.CurrentDefinition != null)
            {
                stanceText.text = _stance.CurrentDefinition.stanceName;
            }
        }

        /// <summary>Called by PlayerStamina (or combat) to flash the stamina bar.</summary>
        public void FlashStamina()
        {
            _staminaFlashTimer = staminaFlashDuration;
        }
    }
}
