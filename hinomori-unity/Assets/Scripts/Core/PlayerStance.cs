using UnityEngine;

namespace Hinomori
{
    /// <summary>
    /// Manages the player's four combat stances. Stance switching is instant and
    /// grants different combat modifiers + effectiveness against enemy archetypes.
    /// ORIGINAL prototype. No Ghost of Tsushima / Sony / Sucker Punch content.
    /// </summary>
    public class PlayerStance : MonoBehaviour
    {
        [SerializeField] private StanceDefinition[] stances;
        [SerializeField] private HEnum.Stance initialStance = HEnum.Stance.Swift;
        [SerializeField] private float switchCooldown = 0.2f;

        private int _currentIndex;
        private float _switchTimer;

        public HEnum.Stance Current => (HEnum.Stance)_currentIndex;
        public StanceDefinition CurrentDefinition => stances != null && stances.Length > _currentIndex ? stances[_currentIndex] : null;

        // Cached modifier accessors (cheap, no allocation)
        public float CurrentMoveSpeed => CurrentDefinition != null ? CurrentDefinition.moveSpeed : 1f;
        public float CurrentLightDamage => CurrentDefinition != null ? CurrentDefinition.lightDamage : 1f;
        public float CurrentHeavyDamage => CurrentDefinition != null ? CurrentDefinition.heavyDamage : 1f;
        public float CurrentStaggerDamage => CurrentDefinition != null ? CurrentDefinition.staggerDamage : 1f;
        public float CurrentStaminaCost => CurrentDefinition != null ? CurrentDefinition.staminaCost : 1f;
        public float CurrentDodgeDistance => CurrentDefinition != null ? CurrentDefinition.dodgeDistance : 1f;

        private void Awake()
        {
            if (stances == null || stances.Length == 0)
            {
                Debug.LogWarning("[PlayerStance] No stance definitions assigned. Using defaults.");
                return;
            }
            _currentIndex = Mathf.Clamp((int)initialStance, 0, stances.Length - 1);
        }

        private void Update()
        {
            if (_switchTimer > 0f) _switchTimer -= Time.deltaTime;
        }

        /// <summary>Switch to a specific stance. Returns true on success.</summary>
        public bool SwitchTo(HEnum.Stance stance)
        {
            int idx = (int)stance;
            if (stances == null || idx < 0 || idx >= stances.Length) return false;
            if (idx == _currentIndex) return true;
            if (_switchTimer > 0f) return false;

            _currentIndex = idx;
            _switchTimer = switchCooldown;
            return true;
        }

        /// <summary>Next stance in the cycle (wrap).</summary>
        public bool CycleToNext()
        {
            int next = (_currentIndex + 1) % stances.Length;
            return SwitchTo((HEnum.Stance)next);
        }

        /// <summary>
        /// Multiplier applied to damage dealt to a given enemy archetype display name
        /// when in the current stance. Falls back to 1.0 if no match.
        /// </summary>
        public float EffectivenessVs(string archetypeDisplay)
        {
            var def = CurrentDefinition;
            if (def == null || string.IsNullOrEmpty(archetypeDisplay)) return 1f;

            if (archetypeDisplay.IndexOf("Sword", System.StringComparison.OrdinalIgnoreCase) >= 0)
                return def.vsSwordsman;
            if (archetypeDisplay.IndexOf("Spear", System.StringComparison.OrdinalIgnoreCase) >= 0)
                return def.vsSpearman;
            if (archetypeDisplay.IndexOf("Brute", System.StringComparison.OrdinalIgnoreCase) >= 0)
                return def.vsBrute;
            return 1f;
        }
    }
}
