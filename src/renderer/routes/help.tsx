import {
  Accordion,
  Badge,
  Box,
  Code,
  Container,
  Divider,
  Flex,
  Stack,
  Text,
  Title,
} from '@mantine/core'
import {
  IconBolt,
  IconBrain,
  IconBrush,
  IconChartBar,
  IconCode,
  IconFlask,
  IconHelp,
  IconLayoutGrid,
  IconMicroscope,
  IconNetwork,
  IconPhoto,
  IconPlayerPlay,
  IconTool,
  IconVariable,
} from '@tabler/icons-react'
import { createFileRoute } from '@tanstack/react-router'
import { type ReactNode } from 'react'
import Page from '@/components/layout/Page'
import { useIsSmallScreen } from '@/hooks/useScreenChange'

export const Route = createFileRoute('/help')({
  component: RouteComponent,
})

function RouteComponent() {
  const isSmallScreen = useIsSmallScreen()

  return (
    <Page title="Help & Guide">
      <Container size="md" p={0}>
        <Stack gap="lg" px={isSmallScreen ? 'sm' : 'md'} py={isSmallScreen ? 'xl' : 'md'}>

          {/* Intro */}
          <Box p="md" className="rounded-lg bg-chatbox-background-secondary">
            <Title order={4} mb="xs">7 Across — Teacher Guide</Title>
            <Text c="chatbox-secondary" size="sm">
              7 Across lets you build interactive AI lessons as grids. Each lesson is a sequence
              of <strong>turns</strong>, and each turn has a row of <strong>nodes</strong> across
              fixed columns. The AI runs through turns top-to-bottom, executing the nodes in each
              turn in a fixed semantic order.
            </Text>
          </Box>

          {/* ── Grid Editor ── */}
          <SectionHeader icon={<IconNetwork size={18} />} title="Grid Editor" />
          <Accordion variant="separated" radius="md">
            <Accordion.Item value="overview">
              <Accordion.Control>How the grid works</Accordion.Control>
              <Accordion.Panel>
                <Stack gap="xs">
                  <Text size="sm">
                    The lesson grid has <strong>6 fixed columns</strong>, each for a different
                    kind of node, and any number of <strong>turn rows</strong>. Each cell can hold
                    one node. Nodes in the same turn execute in this order:
                  </Text>
                  <Stack gap={4}>
                    <VarRow name="1. Character" source="injects NPC name/voice/mood into variables" />
                    <VarRow name="2. Tool Call" source="fetches external data before the scene runs" />
                    <VarRow name="3. Scene" source="AI generates the main narrative (blocks for student input)" />
                    <VarRow name="4. Image" source="auto-advances after displaying the image" />
                    <VarRow name="5. NPC Dialogue" source="character speaks after the scene sets context" />
                    <VarRow name="6. Chess / Simulation" source="interactive activity" />
                    <VarRow name="7. Gate" source="evaluates the student; routes to next turn on pass" />
                  </Stack>
                  <Text size="sm" mt="xs">
                    Turns are added/removed with <Code>+ Turn</Code> / <Code>− Turn</Code> at the
                    bottom of the grid. Click any filled cell to open its properties panel on the right.
                  </Text>
                </Stack>
              </Accordion.Panel>
            </Accordion.Item>

            <Accordion.Item value="columns">
              <Accordion.Control>Columns and what goes in them</Accordion.Control>
              <Accordion.Panel>
                <Stack gap="xs">
                  <ArgTable rows={[
                    ['World',      '🌍', 'scene node — main narrative moment'],
                    ['Characters', '👤', 'character or npc_dialogue node'],
                    ['Story',      '💬', 'npc_dialogue node'],
                    ['Image',      '🖼',  'image node — atmosphere visual'],
                    ['Challenge',  '◆',  'gate node — assessment & routing'],
                    ['Milestone',  '✦',  'tool_call, chess_game, or simulation node'],
                  ]} />
                  <Text size="sm" c="chatbox-tertiary">
                    Click an empty cell to place a node of the column's allowed type(s).
                  </Text>
                </Stack>
              </Accordion.Panel>
            </Accordion.Item>

            <Accordion.Item value="routing">
              <Accordion.Control>How turns connect (gate routing)</Accordion.Control>
              <Accordion.Panel>
                <Stack gap="xs">
                  <Text size="sm">
                    Flow between turns is controlled entirely by the <strong>gate</strong> node.
                    Every gate has a <strong>pass row</strong> and a <strong>fail row</strong>:
                  </Text>
                  <Stack gap={4}>
                    <InfoRow label="Pass row" value="Which turn to jump to when the student's response satisfies the gate condition. Default: next turn." />
                    <InfoRow label="Fail row" value="Which turn to loop back to when the student fails. Default: current turn's scene node (retry)." />
                  </Stack>
                  <Text size="sm">
                    Set these in the gate properties panel by typing a turn number. A turn without
                    a gate auto-advances to the next turn.
                  </Text>
                </Stack>
              </Accordion.Panel>
            </Accordion.Item>

            <Accordion.Item value="saving">
              <Accordion.Control>Saving and testing</Accordion.Control>
              <Accordion.Panel>
                <Stack gap="xs">
                  <Text size="sm">
                    Changes save automatically. Click <strong>▶ Run</strong> in the top bar to
                    open an encounter session with the current graph. Use the <strong>Test Tool</strong> button
                    in any tool_call node panel to preview a tool's output in isolation.
                  </Text>
                </Stack>
              </Accordion.Panel>
            </Accordion.Item>
          </Accordion>

          {/* ── Node Types ── */}
          <SectionHeader icon={<IconLayoutGrid size={18} />} title="Node Types" />
          <Accordion variant="separated" radius="md">

            <Accordion.Item value="scene">
              <Accordion.Control>
                <Flex align="center" gap="xs"><span>🎬</span><span>scene — World column</span></Flex>
              </Accordion.Control>
              <Accordion.Panel>
                <Stack gap="xs">
                  <Text size="sm">
                    The core narrative node. Claude receives the prompt and generates a structured
                    response — scene header, prose, dialogue, choices, info cards — then waits for
                    the student to reply before the lesson advances.
                  </Text>
                  <Text size="sm">
                    Use <Code>{'{{variableName}}'}</Code> in the prompt to inject data from earlier
                    tool calls or variables.
                  </Text>
                  <Text size="sm" c="chatbox-tertiary">
                    Example: <Code>{"Describe {{artTitle}} by {{artArtist}} to the student and ask what emotion the painting evokes."}</Code>
                  </Text>
                  <ArgTable rows={[
                    ['Prompt', 'textarea', 'What Claude should generate / ask. Supports {{variable}} interpolation.'],
                    ['Location', 'text', 'Optional place name injected as a variable.'],
                    ['Year / Period', 'text', 'Optional time context.'],
                    ['Atmosphere', 'textarea', '2–3 sensory details Claude can reference.'],
                  ]} />
                </Stack>
              </Accordion.Panel>
            </Accordion.Item>

            <Accordion.Item value="location">
              <Accordion.Control>
                <Flex align="center" gap="xs"><span>📍</span><span>location — Characters column</span></Flex>
              </Accordion.Control>
              <Accordion.Panel>
                <Stack gap="xs">
                  <Text size="sm">
                    Auto-advancing. Injects place, year, and atmosphere into the state variables
                    so subsequent scene and NPC dialogue nodes can reference them without you
                    repeating the context in every prompt.
                  </Text>
                  <ArgTable rows={[
                    ['Name', 'text', 'Place name — e.g. "Reykjavík, Iceland"'],
                    ['Year / Period', 'text', 'Optional — e.g. "1972"'],
                    ['Atmosphere', 'textarea', 'Sensory details — e.g. "Cold, fluorescent lighting, hushed crowd"'],
                  ]} />
                </Stack>
              </Accordion.Panel>
            </Accordion.Item>

            <Accordion.Item value="character">
              <Accordion.Control>
                <Flex align="center" gap="xs"><span>👤</span><span>character — Characters column</span></Flex>
              </Accordion.Control>
              <Accordion.Panel>
                <Stack gap="xs">
                  <Text size="sm">
                    Auto-advancing. Registers an NPC's voice, role, and mood so Claude uses a
                    consistent personality when generating their dialogue.
                  </Text>
                  <ArgTable rows={[
                    ['Name', 'text', 'The character\'s display name'],
                    ['Role', 'dropdown', 'mentor / antagonist / peer / witness'],
                    ['Voice', 'text', 'Personality/speech style — e.g. "sardonic, measured, uses chess metaphors"'],
                    ['Agenda', 'text', 'What they want from this scene (optional)'],
                    ['Mood', 'dropdown', 'neutral / impatient / impressed / curious / skeptical'],
                  ]} />
                </Stack>
              </Accordion.Panel>
            </Accordion.Item>

            <Accordion.Item value="npc_dialogue">
              <Accordion.Control>
                <Flex align="center" gap="xs"><span>💬</span><span>npc_dialogue — Story / Characters column</span></Flex>
              </Accordion.Control>
              <Accordion.Panel>
                <Stack gap="xs">
                  <Text size="sm">
                    Claude generates a line (or short exchange) of in-character dialogue from the
                    named character. Auto-advances after generation — no student input required.
                  </Text>
                  <ArgTable rows={[
                    ['Character', 'text', 'Name of the character (must match a character node in the same or earlier turn)'],
                    ['Style', 'dropdown', 'socratic / demonstration / challenge / story'],
                    ['Prompt', 'textarea', 'What the character wants to convey or ask'],
                  ]} />
                </Stack>
              </Accordion.Panel>
            </Accordion.Item>

            <Accordion.Item value="image">
              <Accordion.Control>
                <Flex align="center" gap="xs"><IconPhoto size={16} /><span>image — Image column</span></Flex>
              </Accordion.Control>
              <Accordion.Panel>
                <Stack gap="xs">
                  <Text size="sm">
                    Auto-advancing. Displays a pre-generated image alongside the scene. Write a
                    prompt in the editor, click <strong>🖼 Generate Image</strong> to produce it
                    (requires an image-capable model), and the result is stored in the node so it
                    renders the same way every time.
                  </Text>
                  <ArgTable rows={[
                    ['Prompt', 'textarea', 'Image generation prompt — e.g. "A candlelit chessboard in 1950s Paris, cinematic"'],
                  ]} />
                  <Text size="sm" c="chatbox-tertiary">Sets variable: <Code>imageData</Code> (base64 data URL)</Text>
                </Stack>
              </Accordion.Panel>
            </Accordion.Item>

            <Accordion.Item value="gate">
              <Accordion.Control>
                <Flex align="center" gap="xs"><span>◆</span><span>gate — Challenge column</span></Flex>
              </Accordion.Control>
              <Accordion.Panel>
                <Stack gap="xs">
                  <Text size="sm">
                    Blocks until the student's response satisfies a condition. On pass it routes
                    to the pass turn; on fail it loops back (retry). If <Code>maxAttempts</Code> is
                    exceeded the lesson enters "stuck" mode and Claude helps the student out.
                  </Text>
                  <Text size="sm">
                    If a <strong>rubric</strong> is set, Claude evaluates the student's response
                    blindly (without the full conversation history) and injects these variables:
                  </Text>
                  <Stack gap={4}>
                    <VarRow name="eval_confidence" source="0–1  (how confident the student sounds)" />
                    <VarRow name="eval_accuracy" source="0–1  (factual correctness)" />
                    <VarRow name="eval_creativity" source="0–1  (originality)" />
                    <VarRow name="eval_reasoning" source="true/false  (structured reasoning present)" />
                  </Stack>
                  <Text size="sm" c="chatbox-tertiary" mt="xs">
                    Example pass condition: <Code>variables.eval_accuracy &gt; 0.7</Code>
                  </Text>
                  <ArgTable rows={[
                    ['Pass Condition', 'text', 'JS expression — e.g. variables.eval_accuracy > 0.7'],
                    ['Rubric', 'textarea', 'What the student must demonstrate (evaluated by Claude)'],
                    ['Max Attempts', 'number', 'Attempts before "stuck" triggers (default 3)'],
                    ['Concept Tag', 'text', 'Marks this concept as learned on pass — e.g. "endgame-tactics"'],
                    ['Pass Row', 'number', 'Turn number to jump to on pass (default: next turn)'],
                    ['Fail Row', 'number', 'Turn number to loop back to on fail (default: current scene)'],
                  ]} />
                </Stack>
              </Accordion.Panel>
            </Accordion.Item>

            <Accordion.Item value="tool_call">
              <Accordion.Control>
                <Flex align="center" gap="xs"><IconTool size={16} /><span>tool_call — Milestone column</span></Flex>
              </Accordion.Control>
              <Accordion.Panel>
                <Stack gap="xs">
                  <Text size="sm">
                    Calls a built-in tool and stores the result as variables. Visual blocks (info
                    cards, 3D scenes) are also appended to the chat. Use <strong>Test Tool</strong> in
                    the properties panel to preview the output before running the full lesson.
                  </Text>
                  <Text size="sm" c="chatbox-tertiary">
                    See the <strong>Tool Reference</strong> section below for all available tools
                    and their arguments.
                  </Text>
                </Stack>
              </Accordion.Panel>
            </Accordion.Item>

            <Accordion.Item value="chess_game">
              <Accordion.Control>
                <Flex align="center" gap="xs"><span>♟</span><span>chess_game — Milestone column</span></Flex>
              </Accordion.Control>
              <Accordion.Panel>
                <Stack gap="xs">
                  <Text size="sm">
                    Displays an interactive chess board. Blocks until the student makes a move (or
                    the lesson continues). Optionally analyzes the student's move with Claude and
                    injects commentary.
                  </Text>
                  <ArgTable rows={[
                    ['FEN', 'text', 'Starting position in FEN notation — or use {{puzzleFen}} from a tool call'],
                    ['Caption', 'text', 'Text shown above the board'],
                    ['Analyze on move', 'checkbox', 'If checked, Claude comments on the student\'s move'],
                    ['Player color', 'dropdown', 'white / black'],
                  ]} />
                </Stack>
              </Accordion.Panel>
            </Accordion.Item>

            <Accordion.Item value="simulation">
              <Accordion.Control>
                <Flex align="center" gap="xs"><span>⚗️</span><span>simulation — Milestone column</span></Flex>
              </Accordion.Control>
              <Accordion.Panel>
                <Stack gap="xs">
                  <Text size="sm">
                    Displays an interactive physics simulation. The student adjusts parameters
                    (angle, velocity, etc.) and submits a result. On submit, output variables are
                    merged into state so a gate condition can check them.
                  </Text>
                  <Text size="sm">
                    Write a natural-language description and click <strong>⚗️ Generate Sim Config</strong> —
                    Claude produces the simulation parameters (gravity, target, controls) from your
                    description.
                  </Text>
                  <ArgTable rows={[
                    ['Type', 'dropdown', 'Projectile Motion (more types planned)'],
                    ['Description', 'textarea', 'e.g. "Mars gravity, student launches a probe to hit a crater 600 m away"'],
                  ]} />
                  <Text size="sm" c="chatbox-tertiary">
                    Sets variables after submit: <Code>landingX</Code>, <Code>flightTime</Code>, <Code>maxHeight</Code>, <Code>success</Code>
                  </Text>
                </Stack>
              </Accordion.Panel>
            </Accordion.Item>

            <Accordion.Item value="xp">
              <Accordion.Control>
                <Flex align="center" gap="xs"><span>✦</span><span>xp / concept (auto-advancing)</span></Flex>
              </Accordion.Control>
              <Accordion.Panel>
                <Stack gap="xs">
                  <Text size="sm">
                    Silently marks a concept as learned in the student's session state.
                    Auto-advances with no visible output. Useful for tracking progress milestones
                    without a full gate. Note: the gate node's <strong>Concept Tag</strong> field
                    does the same thing automatically on pass — you only need a separate xp node
                    for unconditional concept tracking.
                  </Text>
                  <ArgTable rows={[
                    ['Concept', 'text', 'e.g. "endgame-tactics", "impressionism-colour"'],
                  ]} />
                </Stack>
              </Accordion.Panel>
            </Accordion.Item>

          </Accordion>

          {/* ── Variables ── */}
          <SectionHeader icon={<IconVariable size={18} />} title="Variables" />
          <Box p="md" className="rounded-lg bg-chatbox-background-secondary">
            <Stack gap="sm">
              <Text size="sm">
                Variables flow through the whole lesson. Inject any variable with{' '}
                <Code>{'{{variableName}}'}</Code> in prompt, atmosphere, or caption fields.
                Tools set variables automatically (see Tool Reference). The gate rubric evaluator
                also sets <Code>eval_*</Code> variables.
              </Text>
              <Divider />
              <Text size="sm" fw={600}>Variables set by tools:</Text>
              <Stack gap={4}>
                <VarRow name="artTitle" source="met_artwork / chicago_artwork" />
                <VarRow name="artArtist" source="met_artwork / chicago_artwork" />
                <VarRow name="artYear" source="met_artwork / chicago_artwork" />
                <VarRow name="artMedium" source="met_artwork / chicago_artwork" />
                <VarRow name="artImageUrl" source="met_artwork / chicago_artwork" />
                <VarRow name="moleculeName" source="pdb_molecule / pubchem_molecule" />
                <VarRow name="moleculeFormula" source="pubchem_molecule" />
                <VarRow name="quakeCount" source="usgs_earthquakes" />
                <VarRow name="quakeMagnitudes" source="usgs_earthquakes" />
                <VarRow name="planetName" source="nasa_horizons_planet" />
                <VarRow name="imageData" source="image node (base64 data URL)" />
                <VarRow name="puzzleFen" source="lichess tools" />
              </Stack>
              <Divider />
              <Text size="sm" fw={600}>Variables set by gate rubric evaluation:</Text>
              <Stack gap={4}>
                <VarRow name="eval_accuracy" source="0–1  factual correctness" />
                <VarRow name="eval_confidence" source="0–1  how confident the response sounds" />
                <VarRow name="eval_creativity" source="0–1  originality" />
                <VarRow name="eval_reasoning" source="true/false  structured reasoning present" />
              </Stack>
            </Stack>
          </Box>

          {/* ── Tools ── */}
          <SectionHeader icon={<IconTool size={18} />} title="Tool Reference" />
          <Accordion variant="separated" radius="md">

            <Accordion.Item value="met">
              <Accordion.Control>
                <Flex align="center" gap="xs"><IconBrush size={16} /><span>met_artwork — Metropolitan Museum of Art</span></Flex>
              </Accordion.Control>
              <Accordion.Panel>
                <Stack gap="xs">
                  <Text size="sm">Searches the Met's public domain collection and shows a 3D gallery view.</Text>
                  <ArgTable rows={[
                    ['query', 'text', 'Artist name, style, period, or subject'],
                    ['department', 'dropdown', 'Optional filter — e.g. "European Paintings", "Modern and Contemporary Art"'],
                  ]} />
                  <Text size="sm" c="chatbox-tertiary">Sets: artTitle, artArtist, artYear, artMedium, artDepartment, artImageUrl, artObjectUrl, artMuseum</Text>
                </Stack>
              </Accordion.Panel>
            </Accordion.Item>

            <Accordion.Item value="chicago">
              <Accordion.Control>
                <Flex align="center" gap="xs"><IconBrush size={16} /><span>chicago_artwork — Art Institute of Chicago</span></Flex>
              </Accordion.Control>
              <Accordion.Panel>
                <Stack gap="xs">
                  <Text size="sm">Searches the AIC open collection and shows a 3D gallery view.</Text>
                  <ArgTable rows={[
                    ['query', 'text', 'Artist name, style, or subject'],
                  ]} />
                  <Text size="sm" c="chatbox-tertiary">Sets: artTitle, artArtist, artYear, artMedium, artDepartment, artOrigin, artImageUrl, artMuseum</Text>
                </Stack>
              </Accordion.Panel>
            </Accordion.Item>

            <Accordion.Item value="pdb">
              <Accordion.Control>
                <Flex align="center" gap="xs"><IconMicroscope size={16} /><span>pdb_molecule — RCSB Protein Data Bank</span></Flex>
              </Accordion.Control>
              <Accordion.Panel>
                <Stack gap="xs">
                  <Text size="sm">Fetches a protein/molecule by PDB ID and renders a 3D ball-and-stick model with CPK element coloring.</Text>
                  <ArgTable rows={[
                    ['pdb_id', 'text', '4-letter PDB code — e.g. "1CRN", "4HHB" (haemoglobin), "1BNA" (DNA)'],
                  ]} />
                  <Text size="sm" c="chatbox-tertiary">Sets: moleculeName, moleculeAtomCount, moleculePdbId</Text>
                </Stack>
              </Accordion.Panel>
            </Accordion.Item>

            <Accordion.Item value="pubchem">
              <Accordion.Control>
                <Flex align="center" gap="xs"><IconFlask size={16} /><span>pubchem_molecule — PubChem small molecules</span></Flex>
              </Accordion.Control>
              <Accordion.Panel>
                <Stack gap="xs">
                  <Text size="sm">Looks up a small molecule by name via PubChem and renders its 3D conformer.</Text>
                  <ArgTable rows={[
                    ['name', 'text', 'Common name — e.g. "aspirin", "caffeine", "glucose", "penicillin"'],
                  ]} />
                  <Text size="sm" c="chatbox-tertiary">Sets: moleculeName, moleculeFormula, moleculeCID, moleculeWeight</Text>
                </Stack>
              </Accordion.Panel>
            </Accordion.Item>

            <Accordion.Item value="earthquakes">
              <Accordion.Control>
                <Flex align="center" gap="xs"><IconChartBar size={16} /><span>usgs_earthquakes — USGS Earthquake Feed</span></Flex>
              </Accordion.Control>
              <Accordion.Panel>
                <Stack gap="xs">
                  <Text size="sm">Fetches recent earthquakes from USGS and plots them on a 3D globe — spheres sized by magnitude.</Text>
                  <ArgTable rows={[
                    ['timeRange', 'dropdown', '"day", "week" (default), or "month"'],
                    ['minMagnitude', 'number', 'Minimum magnitude to display (default 4.5)'],
                  ]} />
                  <Text size="sm" c="chatbox-tertiary">Sets: quakeCount, quakeMagnitudes, quakeTimeRange, quakeMinMag</Text>
                </Stack>
              </Accordion.Panel>
            </Accordion.Item>

            <Accordion.Item value="planet">
              <Accordion.Control>
                <Flex align="center" gap="xs"><IconBolt size={16} /><span>nasa_horizons_planet — Solar System</span></Flex>
              </Accordion.Control>
              <Accordion.Panel>
                <Stack gap="xs">
                  <Text size="sm">Renders a planet or the full solar system using Keplerian orbital elements. Positions are approximate but visually accurate for teaching.</Text>
                  <ArgTable rows={[
                    ['planet', 'dropdown', '"mercury" "venus" "earth" "mars" "jupiter" "saturn" "uranus" "neptune" or "all"'],
                  ]} />
                  <Text size="sm" c="chatbox-tertiary">Sets: planetName, planetRadius, planetDistanceAU, planetOrbitalPeriod</Text>
                </Stack>
              </Accordion.Panel>
            </Accordion.Item>

          </Accordion>

          {/* ── Running a Lesson ── */}
          <SectionHeader icon={<IconPlayerPlay size={18} />} title="Running a Lesson" />
          <Accordion variant="separated" radius="md">
            <Accordion.Item value="how-run">
              <Accordion.Control>What happens when a student opens a lesson</Accordion.Control>
              <Accordion.Panel>
                <Stack gap="xs">
                  <ol style={{ margin: 0, paddingLeft: 20, fontSize: 13, lineHeight: 1.8 }}>
                    <li>The runner loads the graph and starts at turn 1.</li>
                    <li>Nodes in the turn execute in semantic order (character → tool → scene → image → dialogue → activity → gate).</li>
                    <li>The scene node blocks — Claude generates content and waits for the student to reply.</li>
                    <li>The gate evaluates the student's response. Pass → next turn. Fail → retry.</li>
                    <li>After the last turn completes, the AI gives a wrap-up response, then waits for student questions.</li>
                  </ol>
                </Stack>
              </Accordion.Panel>
            </Accordion.Item>

            <Accordion.Item value="continuation">
              <Accordion.Control>After the lesson ends — continuation mode</Accordion.Control>
              <Accordion.Panel>
                <Stack gap="xs">
                  <Text size="sm">
                    Once all turns complete, the runner re-runs the graph at "depth 1". This lets
                    the AI answer follow-up questions or run additional tool calls with the full
                    lesson context still available — without looping the lesson again.
                  </Text>
                  <Text size="sm">
                    Tool calls at depth 1 do not trigger another lesson reset, so there's no
                    infinite loop risk.
                  </Text>
                </Stack>
              </Accordion.Panel>
            </Accordion.Item>

            <Accordion.Item value="student-profile">
              <Accordion.Control>Student profile</Accordion.Control>
              <Accordion.Panel>
                <Stack gap="xs">
                  <Text size="sm">
                    Students set their name, learner level (beginner / intermediate / advanced),
                    and interests in Settings. This profile is automatically injected into the
                    system prompt — Claude adjusts vocabulary, pacing, and examples accordingly.
                  </Text>
                </Stack>
              </Accordion.Panel>
            </Accordion.Item>
          </Accordion>

          {/* ── Tips ── */}
          <SectionHeader icon={<IconCode size={18} />} title="Tips & Patterns" />
          <Box p="md" className="rounded-lg bg-chatbox-background-secondary">
            <Stack gap="sm">
              <TipRow tip="Put a tool_call in turn 1 and reference its variables in the scene prompt — the AI will have rich context about the artwork, molecule, or planet." />
              <Divider />
              <TipRow tip="Set a gate rubric like 'Student names at least two visual elements in the painting' — Claude evaluates this without seeing the chat, so grading is unbiased." />
              <Divider />
              <TipRow tip="Use the simulation node on Mars/Moon gravity to make the same physics concept feel fresh — just change the description and regenerate the config." />
              <Divider />
              <TipRow tip="Use the Test Tool button in the properties panel to check that a tool returns the expected data before wiring it into a full lesson." />
              <Divider />
              <TipRow tip="Keep scene prompts to 1–2 sentences. Claude fills in the detail — over-specifying the prompt makes responses feel rigid." />
              <Divider />
              <TipRow tip="Use the gate's Concept Tag field instead of adding a separate xp node — it marks the concept learned automatically when the gate passes." />
            </Stack>
          </Box>

          {/* ── Narrator Context ── */}
          <SectionHeader icon={<IconHelp size={18} />} title="Narrator Context" />
          <Box p="md" className="rounded-lg bg-chatbox-background-secondary">
            <Text size="sm">
              The <strong>Narrator Context</strong> field (top of the editor, above the grid) sets
              the overall framing for the AI narrator. Leave it blank for the default "time-traveler
              guide" persona, or write a custom context like{' '}
              <Code>"You are a curator at the Louvre guiding a virtual tour."</Code>
              {' '}This context persists across all turns.
            </Text>
          </Box>

        </Stack>
      </Container>
    </Page>
  )
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function SectionHeader({ icon, title }: { icon: ReactNode; title: string }) {
  return (
    <Flex align="center" gap="xs" mt="xs">
      <Box c="chatbox-brand">{icon}</Box>
      <Title order={5}>{title}</Title>
    </Flex>
  )
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <Flex gap="xs" wrap="wrap">
      <Badge variant="light" size="sm" radius="sm" color="blue">{label}</Badge>
      <Text size="sm" c="chatbox-secondary">{value}</Text>
    </Flex>
  )
}

function VarRow({ name, source }: { name: string; source: string }) {
  return (
    <Flex gap="xs" align="center">
      <Code style={{ minWidth: 160 }}>{name}</Code>
      <Text size="xs" c="chatbox-tertiary">{source}</Text>
    </Flex>
  )
}

function ArgTable({ rows }: { rows: [string, string, string][] }) {
  return (
    <Stack gap={4}>
      {rows.map(([arg, type, desc]) => (
        <Flex key={arg} gap="xs" align="flex-start" wrap="wrap">
          <Code style={{ minWidth: 120 }}>{arg}</Code>
          <Badge variant="outline" size="xs" radius="sm" color="gray" style={{ flexShrink: 0, marginTop: 2 }}>{type}</Badge>
          <Text size="xs" c="chatbox-secondary" style={{ flex: 1, minWidth: 120 }}>{desc}</Text>
        </Flex>
      ))}
    </Stack>
  )
}

function TipRow({ tip }: { tip: string }) {
  return (
    <Flex gap="xs" align="flex-start">
      <Text size="sm" c="chatbox-brand" style={{ flexShrink: 0 }}>→</Text>
      <Text size="sm">{tip}</Text>
    </Flex>
  )
}
