using UnityEngine;

namespace Hinomori
{
    /// <summary>
    /// ScriptableObject defining a combat stance.
    /// Pure data — tunable balance via the Inspector.
    /// ORIGINAL prototype asset. No Ghost of Tsushima / Sony / Sucker Punch content.
    /// </summary>
    [CreateAssetMenu(fileName = "NewStance", menuName = "Hinomori/Stance")]
    public class StanceDefinition : ScriptableObject
    {
        [Header("Identity")]
        public string stanceName = "Swift";

        [Header("Visual")]
        public Color stanceColor = new Color(0.6f, 0.8f, 1.0f);

        [Header("Combat Modifiers")]
        [Tooltip("Movement speed multiplier (1 = baseline).")]
        public float moveSpeed = 1.0f;
        [Tooltip("Light attack damage multiplier.")]
        public float lightDamage = 1.0f;
        [Tooltip("Heavy attack damage multiplier.")]
        public float heavyDamage = 1.0f;
        [Tooltip("Stagger damage multiplier (how hard this stance staggers enemies).")]
        public float staggerDamage = 1.0f;
        [Tooltip("Stamina cost multiplier for attacks (lower = cheaper).")]
        public float staminaCost = 1.0f;
        [Tooltip("Dodge distance multiplier.")]
        public float dodgeDistance = 1.0f;

        [Header("Stance Effectiveness vs enemy archetype")]
        [Tooltip("Multiplier applied to damage dealt to this enemy type when in this stance.")]
        public float vsSwordsman = 1.0f;
        public float vsSpearman = 1.0f;
        public float vsBrute = 1.0f;
    }
}
