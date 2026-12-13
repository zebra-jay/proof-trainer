export interface StudyUnit {
  id: string;
  title: string;
  section: string;
  printedPage: string;
  goal: string;
  exposition: string[];
  example: {
    prompt: string;
    steps: string[];
    conclusion: string;
  };
  proofTool: {
    title: string;
    when: string;
    steps: string[];
  };
  recognition: string[];
  pitfalls: string[];
  check: {
    prompt: string;
    choices: string[];
    answerIndex: number;
    explanation: string;
  };
  practiceLocators: string;
  practiceNumbers: string[];
}

export const CHAPTER_ONE_UNITS: StudyUnit[] = [
  {
    id: 'sets.membership-and-description',
    title: 'Sets and membership',
    section: '1.1',
    printedPage: '1–2',
    goal: 'Describe a collection precisely and move between a condition and the elements it selects.',
    exposition: [
      'A set is a collection determined by a definite membership rule. Its objects can be numbers, points, people, functions, or other mathematical objects. The essential question is whether a proposed object belongs; that decision must not depend on taste or guesswork.',
      'There are two complementary ways to describe a set. Roster form lists its elements. Set-builder form states the universe of allowed objects and the condition they must satisfy. Translating between these forms is a small but important proof skill: it forces you to read every condition and every quantifier.',
      'This book uses the convention that the natural numbers begin at 1. Keep the ambient number system visible when reading a set-builder expression; the same condition over different universes can select different sets.'
    ],
    example: {
      prompt: 'Describe the positive natural numbers less than 5 in both roster and set-builder form.',
      steps: [
        'The allowed objects are natural numbers, so start with 1, 2, 3, … rather than all integers.',
        'Keep exactly those numbers satisfying n < 5. The qualifying values are 1, 2, 3, and 4.',
        'The roster records those values; the set-builder form records the universe and the rule.'
      ],
      conclusion: 'The set is {1, 2, 3, 4} = { n ∈ ℕ : n < 5 }.'
    },
    proofTool: {
      title: 'Translate a condition without changing its universe',
      when: 'A set is defined by a formula, inequality, or verbal property.',
      steps: [
        'Identify the allowed universe (for example, ℕ, ℤ, or ℝ).',
        'Apply the stated condition to an arbitrary allowed object.',
        'List the qualifying objects if the set is finite, or retain the condition if it is not.'
      ]
    },
    recognition: [
      'A colon in set-builder notation usually introduces the property that selects members.',
      'A request to “list the elements” asks you to evaluate the condition, not merely copy it.'
    ],
    pitfalls: [
      'Confusing an element a with the singleton set {a}.',
      'Forgetting the ambient universe when solving an equation or inequality.',
      'Using a vague property that does not determine membership.'
    ],
    check: {
      prompt: 'With ℕ = {1, 2, 3, …}, which set is { n ∈ ℕ : n is even and n < 7 }?',
      choices: ['{0, 2, 4, 6}', '{2, 4, 6}', '{2, 4, 6, 8}', '{1, 3, 5}'],
      answerIndex: 1,
      explanation: 'The universe starts at 1, the parity condition keeps even numbers, and n < 7 removes 8 and larger values. Zero is not in this book’s ℕ.'
    },
    practiceLocators: 'Schaum Chapter 1: Solved 1.1; Supplementary 1.21–1.22.',
    practiceNumbers: ['1.1', '1.21', '1.22']
  },
  {
    id: 'sets.extensional-equality',
    title: 'Equality of sets',
    section: '1.2',
    printedPage: '2',
    goal: 'Understand that a set is determined by its members, not by how those members are written.',
    exposition: [
      'Two sets are equal when they have exactly the same elements. The order of a roster is irrelevant, and writing an element more than once does not create an additional element. A set remembers membership, not the history or formatting of its description.',
      'The most reliable proof method for A = B is double containment. Show A ⊆ B, then show B ⊆ A. Each direction says that an arbitrary member of one set must also satisfy the membership condition for the other.'
    ],
    example: {
      prompt: 'Compare A = {1, 2, 3} and B = {3, 1, 2, 1}.',
      steps: [
        'Every element listed in A (1, 2, and 3) appears in B.',
        'Every element listed in B is one of 1, 2, or 3, so it appears in A.',
        'The repeated 1 in B does not change its membership set.'
      ],
      conclusion: 'A ⊆ B and B ⊆ A, so A = B.'
    },
    proofTool: {
      title: 'Double containment',
      when: 'The statement to prove is an equality between two sets.',
      steps: [
        'Assume x is an arbitrary element of the left-hand set.',
        'Unpack its membership definition and prove x belongs to the right-hand set.',
        'Reverse the roles of the sets and prove the other containment.'
      ]
    },
    recognition: [
      'If two expressions look different but are claimed to denote the same set, compare membership.',
      'If the target is equality, one containment is not enough.'
    ],
    pitfalls: [
      'Treating different roster order as a difference between sets.',
      'Counting repeated entries as distinct elements.',
      'Proving only A ⊆ B and stopping.'
    ],
    check: {
      prompt: 'Which statement is always true for sets?',
      choices: ['{a, b} = {b, a}', '{a, a, b} has three elements', '{a} = a', 'A = B whenever A ⊆ B'],
      answerIndex: 0,
      explanation: 'Set order does not matter. Repetition does not add elements, a singleton set is not its element, and one containment does not imply equality.'
    },
    practiceLocators: 'Schaum Chapter 1: Solved 1.2 and the equality arguments in 1.8–1.16; Supplementary 1.25.',
    practiceNumbers: ['1.2', '1.8', '1.9', '1.10', '1.11', '1.12', '1.13', '1.14', '1.15', '1.16', '1.25']
  },
  {
    id: 'sets.subsets-and-empty-set',
    title: 'Subsets and the empty set',
    section: '1.3',
    printedPage: '2–3',
    goal: 'Distinguish elementhood from containment and reason correctly about the empty set.',
    exposition: [
      'A ⊆ S means that every element of A is also an element of S. The smaller set is allowed to equal the larger one. If A is contained in S but is not equal to S, then A is a proper subset.',
      'Notice the types: x ∈ S relates an object to a set, while A ⊆ S relates one set to another. This distinction matters in proofs and in notation. A subset claim is a universal statement about all elements of the proposed subset.',
      'The empty set has no elements. Therefore the statement “every element of ∅ belongs to S” is true for any S: there is no element that could violate it. This is the standard vacuous-truth principle.'
    ],
    example: {
      prompt: 'Let S = {1, 2, 3}. Decide whether {2} ⊆ S, {1, 2, 3} ⊆ S, and {4} ⊆ S.',
      steps: [
        '{2} is contained because its only element, 2, belongs to S.',
        'S is a subset of itself; subset does not mean proper subset.',
        '{4} is not contained because 4 is a witness that fails the membership test for S.'
      ],
      conclusion: '{2} ⊆ S and S ⊆ S, but {4} ⊄ S.'
    },
    proofTool: {
      title: 'Arbitrary element or counterexample witness',
      when: 'You need to prove or disprove A ⊆ B.',
      steps: [
        'To prove containment, take an arbitrary x ∈ A and show x ∈ B.',
        'To disprove containment, find one x ∈ A with x ∉ B.',
        'Do not confuse a subset statement with a membership statement.'
      ]
    },
    recognition: [
      '“Every element of A is in B” is a subset claim.',
      '“There exists an element of A not in B” is exactly the kind of witness that disproves containment.'
    ],
    pitfalls: [
      'Assuming a subset must be proper.',
      'Writing x ∈ A when the intended statement is A ⊆ S.',
      'Thinking ∅ cannot be a subset because it has no elements.'
    ],
    check: {
      prompt: 'Which statement is true for every set S?',
      choices: ['S ∈ ∅', '∅ ⊆ S', '∅ = S', 'S ⊆ ∅'],
      answerIndex: 1,
      explanation: 'Every element of ∅ belongs to S because ∅ has no elements. The other statements are not true for arbitrary S.'
    },
    practiceLocators: 'Schaum Chapter 1: Solved 1.3 and 1.5–1.7; Supplementary 1.23–1.24.',
    practiceNumbers: ['1.3', '1.5', '1.6', '1.7', '1.23', '1.24']
  },
  {
    id: 'sets.universal-set-and-complement',
    title: 'Universal sets and complements',
    section: '1.4',
    printedPage: '3',
    goal: 'Use complements only relative to a clearly specified universe.',
    exposition: [
      'A universal set U is the ambient collection for the discussion at hand. The complement of A (relative to U) contains exactly those elements of U that are not in A. The universe is part of the meaning of the complement, even when authors suppress it from the notation.',
      'The same condition can produce different complements when the universe changes. “Not in A” does not mean every conceivable object; it means every allowed object in U that fails membership in A.',
      'A and its complement split U into two non-overlapping parts: an object in U is either in A or outside A, but not both.'
    ],
    example: {
      prompt: 'Let U = {1, 2, 3, 4, 5, 6} and A = {1, 3, 5}. Find the complement of A in U.',
      steps: [
        'Write down the universe first: only 1 through 6 are under consideration.',
        'Remove the members of A from U.',
        'The remaining elements are exactly those in U but not in A.'
      ],
      conclusion: 'Aᶜ = U \\setminus A = {2, 4, 6}.'
    },
    proofTool: {
      title: 'Track the ambient universe',
      when: 'A proof or calculation uses complement notation.',
      steps: [
        'State the universe U and verify A ⊆ U.',
        'Translate x ∈ Aᶜ into “x ∈ U and x ∉ A”.',
        'Use that translation rather than treating complement as an absolute operation.'
      ]
    },
    recognition: [
      'If a problem changes from integers to real numbers, check whether the solution set or complement changes.',
      'A complement identity often becomes a short argument with “and” and “not”.'
    ],
    pitfalls: [
      'Taking a complement without knowing the universe.',
      'Forgetting that Aᶜ is still a subset of U.',
      'Treating A and Aᶜ as overlapping.'
    ],
    check: {
      prompt: 'If U = {a, b, c, d} and A = {a, c}, what is Aᶜ relative to U?',
      choices: ['{a, c}', '{b, d}', '{b, c, d}', 'All objects not equal to a or c in any universe'],
      answerIndex: 1,
      explanation: 'The complement contains elements of U that are not in A. It is {b, d}; it is not an absolute collection outside the chosen universe.'
    },
    practiceLocators: 'Schaum Chapter 1: Solved 1.3, 1.5 and 1.11; Supplementary 1.26–1.27.',
    practiceNumbers: ['1.3', '1.5', '1.11', '1.26', '1.27']
  },
  {
    id: 'sets.union-intersection',
    title: 'Union, intersection, and disjointness',
    section: '1.5',
    printedPage: '4',
    goal: 'Translate union and intersection into inclusive “or” and “and”.',
    exposition: [
      'The union A ∪ B contains elements that belong to at least one of A or B. The intersection A ∩ B contains elements that belong to both. The word “or” in mathematics is inclusive: an element in both sets is still in the union.',
      'Two sets are disjoint when their intersection is empty. Disjoint sets need not be equal or have any other special relationship; they simply share no element.',
      'The definitions are logical translations. For an arbitrary x, membership in a union is a disjunction, while membership in an intersection is a conjunction.'
    ],
    example: {
      prompt: 'Let A = {1, 2, 4} and B = {2, 3}. Find A ∪ B and A ∩ B.',
      steps: [
        'For the union, collect every value that occurs in either roster, without repeating the overlap.',
        'For the intersection, keep only values that occur in both rosters.',
        'The shared value is 2.'
      ],
      conclusion: 'A ∪ B = {1, 2, 3, 4} and A ∩ B = {2}.'
    },
    proofTool: {
      title: 'Unpack membership logically',
      when: 'You need to prove a statement involving union or intersection.',
      steps: [
        'Replace x ∈ A ∪ B by “x ∈ A or x ∈ B”.',
        'Replace x ∈ A ∩ B by “x ∈ A and x ∈ B”.',
        'Reason with the resulting alternatives or simultaneous conditions.'
      ]
    },
    recognition: [
      '“At least one” signals union.',
      '“Both”, “common to”, or “shared by” signals intersection.',
      '“No common elements” signals disjointness.'
    ],
    pitfalls: [
      'Removing overlap from the union.',
      'Putting elements from only one set into the intersection.',
      'Confusing disjointness with inequality.'
    ],
    check: {
      prompt: 'If A = {1, 2} and B = {2, 3}, which statement is correct?',
      choices: ['A ∪ B = {1, 3}', 'A ∩ B = {1, 2, 3}', 'A ∪ B = {1, 2, 3} and A ∩ B = {2}', 'A and B are disjoint'],
      answerIndex: 2,
      explanation: 'The union includes all distinct elements from either set; the intersection contains only the shared element 2.'
    },
    practiceLocators: 'Schaum Chapter 1: Solved 1.2 and 1.4; Supplementary 1.25–1.30.',
    practiceNumbers: ['1.2', '1.4', '1.25', '1.26', '1.27', '1.28', '1.29', '1.30']
  },
  {
    id: 'sets.venn-representation',
    title: 'Venn diagrams as a reasoning aid',
    section: '1.6',
    printedPage: '4–5',
    goal: 'Use a picture to discover and check set identities without mistaking it for a proof.',
    exposition: [
      'A Venn diagram represents the universe as a region and sets as regions inside it. Overlap represents intersection; the total area covered by either set represents union; the part of the universe outside a set represents its complement.',
      'A diagram is excellent for seeing which regions an expression selects. It can expose a mistaken interpretation or suggest a law worth proving. But a drawing of a few circles is not, by itself, a proof for arbitrary sets.',
      'The productive workflow is picture first, definitions second: shade the regions to form a conjecture, then prove the identity by translating membership into logical conditions.'
    ],
    example: {
      prompt: 'Compare A ∩ (B ∪ C) with (A ∩ B) ∪ (A ∩ C).',
      steps: [
        'In a Venn picture, the left side keeps the part of A that lies in B or in C.',
        'The right side first selects A ∩ B and A ∩ C, then takes their union.',
        'Both descriptions shade precisely the part of A that overlaps at least one of B and C.'
      ],
      conclusion: 'The picture suggests the distributive law: A ∩ (B ∪ C) = (A ∩ B) ∪ (A ∩ C). Prove it by element chasing.'
    },
    proofTool: {
      title: 'Conjecture visually, justify symbolically',
      when: 'A set identity is difficult to parse at a glance.',
      steps: [
        'Draw the universe and the sets involved.',
        'Shade the left-hand expression and record which regions are selected.',
        'Shade the right-hand expression; if the regions agree, try an element-wise proof from the definitions.'
      ]
    },
    recognition: [
      'Use a Venn diagram when the problem asks which regions satisfy a combination of operations.',
      'If the expression is ambiguous without parentheses, test the possible groupings separately.'
    ],
    pitfalls: [
      'Calling a picture a proof for all possible sets.',
      'Ignoring the universe when shading complements.',
      'Assuming unparenthesized mixed operations have an obvious interpretation.'
    ],
    check: {
      prompt: 'What is the best role for a Venn diagram in a proof of a set identity?',
      choices: ['It replaces all logical justification', 'It helps discover the identity; definitions establish the proof', 'It works only for finite sets', 'It determines the universe automatically'],
      answerIndex: 1,
      explanation: 'The diagram is a visual aid. A general proof still needs to show that membership on one side is equivalent to membership on the other.'
    },
    practiceLocators: 'Schaum Chapter 1: Solved 1.5–1.7; Supplementary 1.25–1.28.',
    practiceNumbers: ['1.5', '1.6', '1.7', '1.25', '1.26', '1.27', '1.28']
  },
  {
    id: 'sets.difference-and-identities',
    title: 'Difference and set identities',
    section: '1.7',
    printedPage: '5–6',
    goal: 'Turn set-operation identities into statements about membership and prove equality by two directions.',
    exposition: [
      'The difference A \\setminus B contains the elements that are in A but not in B. Relative to a fixed universe, this is the same as intersecting A with the complement of B: A \\setminus B = A ∩ Bᶜ.',
      'Set identities are not arbitrary symbol manipulations. Each law is a compact statement that two membership conditions are logically equivalent. Commutativity, associativity, distributivity, and De Morgan laws can all be justified from the definitions.',
      'For equality, the standard proof architecture is double containment. Element chasing makes the logical work explicit: start with an arbitrary element, unpack the operations, and show it satisfies the other side.'
    ],
    example: {
      prompt: 'Let A = {1, 2, 3} and B = {2, 4}. Find A \\setminus B and explain the membership condition.',
      steps: [
        'An element must first belong to A.',
        'It must also fail to belong to B.',
        'Of 1, 2, and 3, only 2 is removed because it belongs to B.'
      ],
      conclusion: 'A \\setminus B = {1, 3}, and x ∈ A \\setminus B exactly when x ∈ A and x ∉ B.'
    },
    proofTool: {
      title: 'Element chasing for set equality',
      when: 'The target is an identity such as a distributive or De Morgan law.',
      steps: [
        'Take arbitrary x in the left-hand set.',
        'Translate each operation into “and”, “or”, and “not”, then derive membership on the right.',
        'Repeat in the reverse direction. The two containments establish equality.'
      ]
    },
    recognition: [
      'A difference expression usually becomes an intersection with a complement.',
      'If the target is a set equality, write “let x be arbitrary” and aim for two containments.',
      'A counterexample can disprove a proposed identity; test small finite sets.'
    ],
    pitfalls: [
      'Reversing A \\setminus B and B \\setminus A.',
      'Applying a distributive or complement law without preserving parentheses.',
      'Proving only one direction of a set equality.'
    ],
    check: {
      prompt: 'Which membership statement is equivalent to x ∈ A \\setminus B?',
      choices: ['x ∈ A or x ∈ B', 'x ∈ A and x ∈ B', 'x ∈ A and x ∉ B', 'x ∉ A and x ∈ B'],
      answerIndex: 2,
      explanation: 'Difference keeps exactly the elements that pass the membership test for A and fail the membership test for B.'
    },
    practiceLocators: 'Schaum Chapter 1: Solved 1.8–1.16; Supplementary 1.25–1.30.',
    practiceNumbers: ['1.8', '1.9', '1.10', '1.11', '1.12', '1.13', '1.14', '1.15', '1.16', '1.25', '1.26', '1.27', '1.28', '1.29', '1.30']
  },
  {
    id: 'sets.cartesian-product',
    title: 'Cartesian products and ordered pairs',
    section: '1.8',
    printedPage: '6–7',
    goal: 'Build a product set and preserve the order of its coordinates.',
    exposition: [
      'The Cartesian product A × B consists of ordered pairs (a, b) with a ∈ A and b ∈ B. The first coordinate is selected from A; the second is selected from B. This is not an unordered pairing.',
      'The order matters: (a, b) and (b, a) are generally different, and A × B is generally different from B × A. Ordered pairs provide the structure needed to describe relations and mappings precisely.',
      'If A and B are finite, every choice of a first coordinate can be paired with every choice of a second coordinate. This gives |A × B| = |A||B|.'
    ],
    example: {
      prompt: 'Let A = {p, q} and B = {0, 1}. List A × B.',
      steps: [
        'Fix the first coordinate p and pair it with each element of B.',
        'Repeat with first coordinate q.',
        'Keep the coordinate order: first from A, second from B.'
      ],
      conclusion: 'A × B = {(p, 0), (p, 1), (q, 0), (q, 1)}.'
    },
    proofTool: {
      title: 'Check each coordinate separately',
      when: 'You need to decide whether an ordered pair belongs to a Cartesian product.',
      steps: [
        'Check that the first coordinate belongs to the first factor.',
        'Check that the second coordinate belongs to the second factor.',
        'Do not swap the coordinates unless the product itself is reversed.'
      ]
    },
    recognition: [
      'A product set is a natural home for ordered pairs.',
      'If a later definition refers to pairs (a, b), identify the source of each coordinate.'
    ],
    pitfalls: [
      'Treating ordered pairs as unordered two-element sets.',
      'Reversing the two factors.',
      'Assuming A × B contains only pairs with different coordinates.'
    ],
    check: {
      prompt: 'If A = {x} and B = {1, 2}, which is A × B?',
      choices: ['{(1, x), (2, x)}', '{(x, 1), (x, 2)}', '{x, 1, 2}', '{(x, x)}'],
      answerIndex: 1,
      explanation: 'The first coordinate comes from A and the second from B, so the two pairs are (x, 1) and (x, 2).'
    },
    practiceLocators: 'Schaum Chapter 1: the product-set construction in 1.8 and mapping problems 1.17–1.20; Supplementary 1.31–1.36.',
    practiceNumbers: ['1.17', '1.18', '1.19', '1.20', '1.31', '1.32', '1.33', '1.34', '1.35', '1.36']
  },
  {
    id: 'functions.mapping-basics',
    title: 'Mappings, domain, codomain, and range',
    section: '1.9',
    printedPage: '7–9',
    goal: 'Recognize a mapping as a rule assigning exactly one output to every input.',
    exposition: [
      'A mapping f from A into B assigns to each element of A exactly one element of B. It can be represented as a special subset of A × B: every possible input appears once as a first coordinate. An input cannot be left without an output or assigned two different outputs.',
      'Keep three sets distinct. The domain is the input set A. The codomain is the declared target set B. The range is the set of outputs that actually occur. The range is always contained in the codomain, but it need not equal it.',
      'If f:A→B and g:B→C, you can apply f first and then g. The composite is a mapping from A to C. The order of application is important; do not assume composition commutes.'
    ],
    example: {
      prompt: 'Define f:{1, 2, 3}→{a, b, c} by f(1)=a, f(2)=a, f(3)=b. Identify its domain, codomain, and range.',
      steps: [
        'The declared input set is {1, 2, 3}; that is the domain.',
        'The declared target set is {a, b, c}; that is the codomain.',
        'The outputs that actually occur are a and b; c is never reached.'
      ],
      conclusion: 'Domain = {1, 2, 3}; codomain = {a, b, c}; range = {a, b}. The mapping is into, but not onto, its codomain.'
    },
    proofTool: {
      title: 'Validate a proposed mapping',
      when: 'A relation or diagram is claimed to define a function.',
      steps: [
        'Check that every domain element has an image.',
        'Check that each domain element has only one image.',
        'Only after that, ask whether every codomain element is reached.'
      ]
    },
    recognition: [
      'Domain-to-codomain language identifies the direction of a mapping.',
      '“Onto” is a comparison between the range and the codomain.',
      'Composition requires the output set of the first map to fit the input set of the next.'
    ],
    pitfalls: [
      'Assuming every codomain element must occur.',
      'Allowing one input to have two outputs.',
      'Confusing the range with the codomain.',
      'Reversing the order of composition.'
    ],
    check: {
      prompt: 'A mapping f:A→B has range R. Which statement must be true?',
      choices: ['R = B', 'R ⊆ B', 'B ⊆ R', 'A = R'],
      answerIndex: 1,
      explanation: 'Every output is required to lie in the codomain, so the range is a subset of the codomain. Equality holds only for an onto mapping.'
    },
    practiceLocators: 'Schaum Chapter 1: Solved 1.17–1.18 and 1.20; Supplementary 1.31–1.36.',
    practiceNumbers: ['1.17', '1.18', '1.20', '1.31', '1.32', '1.33', '1.34', '1.35', '1.36']
  },
  {
    id: 'functions.injective-surjective-bijective',
    title: 'Injective, surjective, and bijective maps',
    section: '1.10',
    printedPage: '9–10',
    goal: 'Separate the no-collision condition from the no-missed-target condition.',
    exposition: [
      'A mapping is injective (one-to-one) when distinct inputs always have distinct outputs. Equivalently, equal outputs force equal inputs. It is surjective (onto) when every element of the codomain is attained. A bijection has both properties.',
      'These are different questions. Injectivity is about collisions among inputs. Surjectivity is about missed targets in the codomain. A function can satisfy either property without satisfying the other.',
      'A bijection pairs the two sets without collisions or omissions. This is the book’s criterion for saying that two sets have the same number of elements.'
    ],
    example: {
      prompt: 'Consider f:{1, 2, 3}→{a, b} with f(1)=a, f(2)=b, f(3)=a.',
      steps: [
        'Inputs 1 and 3 are distinct but have the same image a, so injectivity fails.',
        'Both codomain elements a and b occur as outputs, so the map is onto.',
        'Since it is not injective, it cannot be bijective.'
      ],
      conclusion: 'The mapping is surjective but not injective, hence not bijective.'
    },
    proofTool: {
      title: 'Two separate tests',
      when: 'You are asked to classify a function as injective, onto, or bijective.',
      steps: [
        'Injective: assume f(x)=f(y) and try to prove x=y; to disprove, find a collision.',
        'Surjective: take an arbitrary b in the codomain and solve f(x)=b; to disprove, find a missed b.',
        'Bijective: prove both injectivity and surjectivity.'
      ]
    },
    recognition: [
      '“Distinct inputs” or “equal images” points to injectivity.',
      '“Every element of the codomain” points to surjectivity.',
      'A request for a bijection asks for both conditions.'
    ],
    pitfalls: [
      'Checking only that outputs lie in the codomain and calling the map onto.',
      'Treating injective and surjective as synonyms.',
      'Forgetting that the codomain is part of the function’s specification.'
    ],
    check: {
      prompt: 'A map f:A→B is injective when…',
      choices: ['Every element of B is an output', 'Different inputs have different outputs', 'Every input has at least two outputs', 'Its range is a proper subset of B'],
      answerIndex: 1,
      explanation: 'Injectivity prevents collisions: if f(x)=f(y), then x=y. The condition that every element of B is hit is surjectivity.'
    },
    practiceLocators: 'Schaum Chapter 1: Solved 1.17–1.19; Supplementary 1.32–1.35.',
    practiceNumbers: ['1.17', '1.18', '1.19', '1.32', '1.33', '1.34', '1.35']
  },
  {
    id: 'functions.composition-and-inverses',
    title: 'Identity maps, composition, and inverses',
    section: '1.11',
    printedPage: '10–11',
    goal: 'Understand an inverse as a map that undoes a bijection and track composition order.',
    exposition: [
      'A self-map sends a set into itself. The identity map leaves every element unchanged. If f is a bijection, its inverse sends each output back to the unique input that produced it. Composing a map with its inverse in either order gives the identity.',
      'The uniqueness of the preimage is essential. If a map is not injective, an output may have multiple possible inputs; if it is not onto, some target elements have no preimage. A two-sided inverse therefore exists exactly for bijections.',
      'The inverse of a composition reverses the order: to undo “first f, then g”, undo g first and then undo f. Composition is generally not commutative, so order must be tracked rather than guessed.'
    ],
    example: {
      prompt: 'Let f(x)=x+1 and g(x)=2x on ℝ. Compare g∘f and f∘g.',
      steps: [
        'Apply f first: f(x)=x+1. Then apply g: g(f(x))=2(x+1)=2x+2.',
        'Apply g first: g(x)=2x. Then apply f: f(g(x))=2x+1.',
        'The two resulting rules differ, so the order of composition matters.'
      ],
      conclusion: 'g∘f(x)=2x+2, while f∘g(x)=2x+1; hence g∘f ≠ f∘g.'
    },
    proofTool: {
      title: 'Verify an inverse by composition',
      when: 'You propose an inverse or need to prove a map is bijective.',
      steps: [
        'Define the candidate inverse by reversing the input-output correspondence.',
        'Check f⁻¹∘f is the identity on the original domain.',
        'Check f∘f⁻¹ is the identity on the codomain; both checks establish a two-sided inverse.'
      ]
    },
    recognition: [
      '“Undoes” or “reverses” signals an inverse map.',
      'If a composite is given, read the order of application carefully.',
      'If you need an inverse, first ask whether the original map is bijective.'
    ],
    pitfalls: [
      'Assuming every function has an inverse.',
      'Checking only one side of a proposed two-sided inverse.',
      'Reversing the order incorrectly when inverting a composition.'
    ],
    check: {
      prompt: 'If f and g are bijections and you apply f first, then g, what undoes the composite?',
      choices: ['f⁻¹∘g⁻¹', 'g⁻¹∘f⁻¹', 'f∘g', 'g∘f'],
      answerIndex: 0,
      explanation: 'With the usual right-to-left notation, applying f first and then g is g∘f. Its inverse is f⁻¹∘g⁻¹: undo g first, then f.'
    },
    practiceLocators: 'Schaum Chapter 1: Solved 1.19–1.20; Supplementary 1.31–1.36.',
    practiceNumbers: ['1.19', '1.20', '1.31', '1.32', '1.33', '1.34', '1.35', '1.36']
  }
];

export function getStudyUnit(id: string): StudyUnit | undefined {
  return CHAPTER_ONE_UNITS.find((unit) => unit.id === id);
}
