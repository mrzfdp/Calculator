using UnityEngine;
#if ENABLE_INPUT_SYSTEM
using UnityEngine.InputSystem;
#endif

namespace Hinomori
{
    /// <summary>
    /// Player combat controller. Third-person samurai with light/heavy attack,
    /// block, parry, dodge, stamina and stagger. Drives a simple state machine.
    ///
    /// Combat design (lethal but fair):
    ///  - No bullet-sponge: enemies are staggered via well-timed hits and correct stance.
    ///  - Parry opens a stagger window; correct stance amplifies stagger damage.
    ///
    /// ORIGINAL prototype. No Ghost of Tsushima / Sony / Sucker Punch content.
    /// </summary>
    public class PlayerCombat : MonoBehaviour
    {
        [Header("References")]
        [SerializeField] private PlayerStamina stamina;
        [SerializeField] private PlayerStance stance;
        [SerializeField] private ParrySystem parry;
        [SerializeField] private Transform weaponHitOrigin;   // where attacks spawn
        [SerializeField] private LayerMask enemyLayer;

        [Header("Combat Tuning")]
        [SerializeField] private float lightAttackDamage = 12f;
        [SerializeField] private float heavyAttackDamage = 30f;
        [SerializeField] private float lightAttackRange = 2.6f;
        [SerializeField] private float heavyAttackRange = 2.9f;
        [SerializeField] private float lightAttackDuration = 0.35f;
        [SerializeField] private float heavyAttackDuration = 0.65f;
        [SerializeField] private float lightStaminaCost = 12f;
        [SerializeField] private float heavyStaminaCost = 26f;
        [SerializeField] private float dodgeCost = 22f;
        [SerializeField] private float dodgeDistance = 3.2f;
        [SerializeField] private float dodgeDuration = 0.3f;
        [SerializeField] private float blockStaminaDrain = 8f;   // per second while holding
        [SerializeField] private float staggerThreshold = 60f;   // stagger damage needed to stagger

        private HEnum.PlayerState _state = HEnum.PlayerState.Idle;
        private float _stateTimer;
        private Vector3 _velocity;
        private bool _attackHasHit;
        private Vector3 _facing = Vector3.forward;

        // External input (set by TouchControls or InputSystem)
        public Vector2 MoveInput { get; set; }
        public bool LightPressed { get; set; }
        public bool HeavyPressed { get; set; }
        public bool BlockHeld { get; set; }
        public bool BlockPressed { get; set; }   // edge — used for parry
        public bool DodgePressed { get; set; }

        public HEnum.PlayerState State => _state;
        public bool IsBusy => _state == HEnum.PlayerState.LightAttack ||
                               _state == HEnum.PlayerState.HeavyAttack ||
                               _state == HEnum.PlayerState.Dodging ||
                               _state == HEnum.PlayerState.Staggered ||
                               _state == HEnum.PlayerState.Dead;

        public Vector3 Facing => _facing;

        private void Awake()
        {
            if (stamina == null) stamina = GetComponent<PlayerStamina>();
            if (stance == null) stance = GetComponent<PlayerStance>();
            if (parry == null) parry = GetComponent<ParrySystem>();
            if (weaponHitOrigin == null) weaponHitOrigin = transform;
        }

        private void Update()
        {
            switch (_state)
            {
                case HEnum.PlayerState.Idle:
                case HEnum.PlayerState.Moving:
                    HandleFreeState();
                    break;
                case HEnum.PlayerState.LightAttack:
                case HEnum.PlayerState.HeavyAttack:
                    HandleAttack();
                    break;
                case HEnum.PlayerState.Dodging:
                    HandleDodge();
                    break;
                case HEnum.PlayerState.Staggered:
                    HandleStaggered();
                    break;
            }

            // Face movement or attack direction
            FaceInput();

            // Block stamina drain
            if (_state == HEnum.PlayerState.Blocking && stamina != null)
                stamina.Drain(blockStaminaDrain * Time.deltaTime);
        }

        private void HandleFreeState()
        {
            // Dodge (edge)
            if (DodgePressed)
            {
                DodgePressed = false;
                TryBeginDodge();
                return;
            }

            // Parry / block
            if (BlockPressed || BlockHeld)
            {
                BlockPressed = false;
                EnterBlockOrParry();
                return;
            }

            // Attacks
            if (LightPressed)
            {
                LightPressed = false;
                TryBeginAttack(true);
                return;
            }
            if (HeavyPressed)
            {
                HeavyPressed = false;
                TryBeginAttack(false);
                return;
            }

            // Movement
            _velocity = MoveInput * (stamina != null ? stamina.CurrentMoveSpeed * stance.CurrentMoveSpeed : 5f);
            if (_velocity.magnitude > 0.05f)
                _state = HEnum.PlayerState.Moving;
            else
            {
                _velocity = Vector3.zero;
                _state = HEnum.PlayerState.Idle;
            }
        }

        private void EnterBlockOrParry()
        {
            if (stamina == null || !stamina.CanAfford(0) || stamina.Current < 5f)
            {
                // Too little stamina to block — treat as light stagger risk, ignore.
                return;
            }
            _state = HEnum.PlayerState.Blocking;
            if (parry != null) parry.EnterBlockWindow();
            _stateTimer = 0f;
        }

        private void HandleAttack()
        {
            _stateTimer -= Time.deltaTime;
            bool isLight = _state == HEnum.PlayerState.LightAttack;
            float duration = isLight ? lightAttackDuration : heavyAttackDamage > 0 ? heavyAttackDuration : heavyAttackDuration;

            // Hit window is in the middle of the animation
            if (!_attackHasHit && _stateTimer <= duration * 0.5f && _stateTimer > duration * 0.25f)
            {
                _attackHasHit = true;
                ApplyAttack(isLight);
            }

            if (_stateTimer <= 0f)
                _state = HEnum.PlayerState.Idle;
        }

        private void ApplyAttack(bool isLight)
        {
            float range = isLight ? lightAttackRange : heavyAttackRange;
            float baseDmg = isLight ? lightAttackDamage : heavyAttackDamage;
            float staminaCost = isLight ? lightStaminaCost : heavyStaminaCost;

            if (stamina != null)
            {
                float cost = staminaCost * stance.CurrentStaminaCost;
                if (!stamina.CanAfford(cost))
                {
                    // Out of stamina — attack whiffs, small recovery penalty already handled by state end
                    return;
                }
                stamina.Spend(cost);
            }

            // Stance damage multiplier
            float stanceDmgMult = stance.CurrentLightDamage * (isLight ? 1f : stance.CurrentHeavyDamage / stance.CurrentLightDamage);
            float dmg = baseDmg * stanceDmgMult;

            // Hit detection (sphere)
            Collider[] hits = Physics.OverlapSphere(weaponHitOrigin.position, range, enemyLayer);
            bool hitAny = false;
            foreach (var col in hits)
            {
                var health = col.GetComponent<EnemyHealth>();
                if (health == null || health.IsDead) continue;

                // Stance effectiveness vs this enemy
                float stanceVs = stance.EffectivenessVs(health.ArchetypeDisplay);
                float staggerBonus = stance.CurrentStaggerDamage;

                float dealt = dmg * stanceVs;
                bool staggerHit = stamina != null && stamina.Current >= 1f; // always allow stagger attempt
                health.TakeDamage(dealt, HEnum.HitType.Light, staggerHit, staggerBonus);
                hitAny = true;

                if (parry != null) parry.RegisterAttackHit(health.transform);
            }

            // SFX hook (placeholder)
            if (hitAny) OnAttackHit(isLight);
        }

        private void TryBeginAttack(bool isLight)
        {
            if (IsBusy) return;
            float cost = (isLight ? lightStaminaCost : heavyStaminaCost) * stance.CurrentStaminaCost;
            if (stamina != null && !stamina.CanAfford(cost)) return;

            _state = isLight ? HEnum.PlayerState.LightAttack : HEnum.PlayerState.HeavyAttack;
            _stateTimer = isLight ? lightAttackDuration : heavyAttackDuration;
            _attackHasHit = false;
            _velocity = Vector3.zero;
        }

        private void TryBeginDodge()
        {
            if (IsBusy) return;
            if (stamina != null && !stamina.CanAfford(dodgeCost)) return;
            if (stamina != null) stamina.Spend(dodgeCost);

            _state = HEnum.PlayerState.Dodging;
            _stateTimer = dodgeDuration;
            _velocity = _facing * (dodgeDistance * stance.CurrentDodgeDistance) / Mathf.Max(0.001f, dodgeDuration);
            if (parry != null) parry.GrantIFrames(dodgeDuration);
        }

        private void HandleDodge()
        {
            _stateTimer -= Time.deltaTime;
            if (_stateTimer <= 0f)
            {
                _velocity = Vector3.zero;
                _state = HEnum.PlayerState.Idle;
            }
        }

        private void HandleStaggered()
        {
            _stateTimer -= Time.deltaTime;
            if (_stateTimer <= 0f)
                _state = HEnum.PlayerState.Idle;
        }

        private void FaceInput()
        {
            Vector3 dir = Vector3.zero;
            if (MoveInput.magnitude > 0.1f)
                dir = new Vector3(MoveInput.x, 0f, MoveInput.y);
            if (dir.sqrMagnitude > 0.01f)
                _facing = dir.normalized;
        }

        /// <summary>Called by ParrySystem / EnemyAI when the player should be staggered.</summary>
        public void ForceStagger(float duration = 1.0f)
        {
            if (_state == HEnum.PlayerState.Dead || _state == HEnum.PlayerState.Staggered) return;
            _state = HEnum.PlayerState.Staggered;
            _stateTimer = duration;
            _velocity = Vector3.zero;
        }

        private void OnAttackHit(bool isLight)
        {
            // Placeholder SFX hook — replace with AudioSource.PlayClipAtPoint.
            // No copyrighted audio used.
        }

        private void OnDrawGizmosSelected()
        {
            if (weaponHitOrigin == null) return;
            Gizmos.color = Color.yellow;
            Gizmos.DrawWireSphere(weaponHitOrigin.position, lightAttackRange);
        }
    }
}
