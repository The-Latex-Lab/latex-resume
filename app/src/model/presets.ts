// SPDX-License-Identifier: AGPL-3.0-only
// Example resumes. A preset is the content plan for one field at one experience level:
// which sections appear, in what order, with realistic example text.
// All people, companies and schools here are made up.

import type { Preset, Resume, ResumeMeta } from './types.ts';

export const DEFAULT_META: ResumeMeta = {
  design: 'classic',
  paper: 'letter',
  fontSize: 11,
  margin: 0.5,
  spacing: 1,
  accent: '2354FF',
};

const sweNewGrad: Resume = {
  schema: 1,
  meta: { ...DEFAULT_META },
  basics: {
    name: 'Maya Chen',
    headline: '',
    email: 'maya.chen@example.com',
    phone: '(555) 010-4821',
    location: 'Austin, TX',
    links: [
      { id: 'l1', label: 'linkedin.com/in/mayachen', url: 'https://linkedin.com/in/mayachen' },
      { id: 'l2', label: 'github.com/mayachen', url: 'https://github.com/mayachen' },
    ],
  },
  sections: [
    {
      id: 'education',
      kind: 'entries',
      variant: 'education',
      title: 'Education',
      visible: true,
      items: [
        {
          id: 'e1',
          title: 'Lakeshore University',
          subtitle: 'B.S. in Computer Science, Minor in Statistics. GPA 3.8/4.0',
          location: 'Austin, TX',
          date: 'Aug 2022 -- May 2026',
          bullets: ['Coursework: Data Structures, Algorithms, Operating Systems, Databases, Distributed Systems, Machine Learning'],
        },
      ],
    },
    {
      id: 'experience',
      kind: 'entries',
      variant: 'experience',
      title: 'Experience',
      visible: true,
      items: [
        {
          id: 'x1',
          title: 'Software Engineering Intern',
          subtitle: 'Northwind Labs',
          location: 'Seattle, WA',
          date: 'May 2025 -- Aug 2025',
          bullets: [
            'Built a REST API in Go that serves order history to the mobile app, cutting median response time from 420 ms to 95 ms',
            'Added a Redis cache in front of three slow PostgreSQL queries, which removed 60% of database load at peak hours',
            'Wrote 140 unit and integration tests and raised coverage of the orders service from 54% to 88%',
          ],
        },
        {
          id: 'x2',
          title: 'Undergraduate Research Assistant',
          subtitle: 'Lakeshore University, Systems Lab',
          location: 'Austin, TX',
          date: 'Jan 2024 -- May 2025',
          bullets: [
            'Profiled a distributed key-value store with eBPF and found a lock that limited throughput to 12,000 requests per second',
            'Rewrote the lock as a sharded map and measured a 2.3x gain on a 16-core machine',
            'Co-wrote a workshop paper that describes the method and the results',
          ],
        },
      ],
    },
    {
      id: 'projects',
      kind: 'entries',
      variant: 'projects',
      title: 'Projects',
      visible: true,
      items: [
        {
          id: 'p1',
          title: 'StudyRoom',
          subtitle: 'TypeScript, React, Node.js, PostgreSQL',
          location: '',
          date: '2025',
          bullets: [
            'Built a room booking app used by 1,200 students in its first term, with sign-in through the university account',
            'Designed the schema and wrote the conflict check that prevents double bookings under concurrent requests',
          ],
        },
        {
          id: 'p2',
          title: 'Tiny Raft',
          subtitle: 'Rust',
          location: '',
          date: '2024',
          bullets: ['Implemented the Raft consensus algorithm with leader election, log replication and snapshots, tested with injected network faults'],
        },
      ],
    },
    {
      id: 'skills',
      kind: 'skills',
      title: 'Technical Skills',
      visible: true,
      groups: [
        { id: 's1', label: 'Languages', items: 'Python, Go, TypeScript, Java, Rust, SQL' },
        { id: 's2', label: 'Frameworks', items: 'React, Node.js, FastAPI, gRPC' },
        { id: 's3', label: 'Tools', items: 'Git, Docker, Kubernetes, PostgreSQL, Redis, AWS, Linux' },
      ],
    },
  ],
};

const sweExperienced: Resume = {
  schema: 1,
  meta: { ...DEFAULT_META },
  basics: {
    name: 'Arjun Mehta',
    headline: 'Senior Software Engineer',
    email: 'arjun.mehta@example.com',
    phone: '(555) 010-7734',
    location: 'San Francisco, CA',
    links: [
      { id: 'l1', label: 'linkedin.com/in/arjunmehta', url: 'https://linkedin.com/in/arjunmehta' },
      { id: 'l2', label: 'github.com/arjunmehta', url: 'https://github.com/arjunmehta' },
    ],
  },
  sections: [
    {
      id: 'summary',
      kind: 'summary',
      title: 'Summary',
      visible: true,
      text: 'Backend engineer with five years of experience building payment and data systems that handle millions of requests a day. I like hard reliability problems, clear design documents and teams that review each other closely.',
    },
    {
      id: 'experience',
      kind: 'entries',
      variant: 'experience',
      title: 'Experience',
      visible: true,
      items: [
        {
          id: 'x1',
          title: 'Senior Software Engineer',
          subtitle: 'Brightline Payments',
          location: 'San Francisco, CA',
          date: 'Mar 2023 -- Present',
          bullets: [
            'Led the redesign of the ledger service that records 9 million transactions a day, moving it from a single database to a partitioned design with no downtime',
            'Cut the monthly cloud bill for the payments platform by 31% ($410,000 a year) by right-sizing clusters and moving batch jobs to spot instances',
            'Introduced idempotency keys across four services, which ended a class of duplicate-charge incidents (11 in the year before, 0 since)',
            'Mentored four engineers; two were promoted to mid-level within a year',
          ],
        },
        {
          id: 'x2',
          title: 'Software Engineer',
          subtitle: 'Cobalt Systems',
          location: 'Remote',
          date: 'Jul 2020 -- Feb 2023',
          bullets: [
            'Built the event pipeline (Kafka, Flink) that feeds real-time dashboards for 300 enterprise customers',
            'Reduced p99 API latency from 1.8 s to 240 ms by replacing N+1 queries and adding read replicas',
            'Wrote the on-call runbooks and alert rules that brought mean time to recovery from 47 minutes to 12',
          ],
        },
      ],
    },
    {
      id: 'skills',
      kind: 'skills',
      title: 'Skills',
      visible: true,
      groups: [
        { id: 's1', label: 'Languages', items: 'Go, Java, Python, SQL, TypeScript' },
        { id: 's2', label: 'Systems', items: 'PostgreSQL, Kafka, Flink, Redis, Kubernetes, Terraform, AWS' },
        { id: 's3', label: 'Practices', items: 'System design, incident response, code review, technical writing' },
      ],
    },
    {
      id: 'education',
      kind: 'entries',
      variant: 'education',
      title: 'Education',
      visible: true,
      items: [
        {
          id: 'e1',
          title: 'Ridgemont Institute of Technology',
          subtitle: 'B.Tech. in Computer Science and Engineering',
          location: 'Pune, India',
          date: '2016 -- 2020',
          bullets: [],
        },
      ],
    },
  ],
};

const dataScientist: Resume = {
  schema: 1,
  meta: { ...DEFAULT_META },
  basics: {
    name: 'Sofia Alvarez',
    headline: 'Data Scientist',
    email: 'sofia.alvarez@example.com',
    phone: '(555) 010-2296',
    location: 'Boston, MA',
    links: [
      { id: 'l1', label: 'linkedin.com/in/sofiaalvarez', url: 'https://linkedin.com/in/sofiaalvarez' },
      { id: 'l2', label: 'sofiaalvarez.dev', url: 'https://sofiaalvarez.dev' },
    ],
  },
  sections: [
    {
      id: 'experience',
      kind: 'entries',
      variant: 'experience',
      title: 'Experience',
      visible: true,
      items: [
        {
          id: 'x1',
          title: 'Data Scientist',
          subtitle: 'Harborview Health',
          location: 'Boston, MA',
          date: 'Jul 2024 -- Present',
          bullets: [
            'Built a gradient-boosted model that predicts missed appointments (AUC 0.87), now used to schedule reminder calls at 14 clinics',
            'Ran the A/B test that showed reminder calls cut no-shows by 18%, worth about 2,600 extra visits a year',
            'Moved feature pipelines from notebooks to scheduled dbt and Airflow jobs, so the model retrains weekly without manual steps',
          ],
        },
        {
          id: 'x2',
          title: 'Data Science Intern',
          subtitle: 'Fieldstone Analytics',
          location: 'New York, NY',
          date: 'Jun 2023 -- Aug 2023',
          bullets: [
            'Segmented 2.1 million customers with k-means and a follow-up survey, which reshaped two marketing campaigns',
            'Automated a weekly report in Python that had taken an analyst four hours to assemble by hand',
          ],
        },
      ],
    },
    {
      id: 'projects',
      kind: 'entries',
      variant: 'projects',
      title: 'Projects',
      visible: true,
      items: [
        {
          id: 'p1',
          title: 'Bike-share demand forecast',
          subtitle: 'Python, PyTorch, Prophet',
          location: '',
          date: '2024',
          bullets: ['Forecast hourly demand for 600 stations and beat the seasonal baseline by 22% in mean absolute error'],
        },
      ],
    },
    {
      id: 'education',
      kind: 'entries',
      variant: 'education',
      title: 'Education',
      visible: true,
      items: [
        {
          id: 'e1',
          title: 'Ridgemont Institute of Technology',
          subtitle: 'M.S. in Data Science',
          location: 'Cambridge, MA',
          date: '2022 -- 2024',
          bullets: [],
        },
        {
          id: 'e2',
          title: 'Universidad del Valle Central',
          subtitle: 'B.S. in Mathematics',
          location: 'Bogotá, Colombia',
          date: '2018 -- 2022',
          bullets: [],
        },
      ],
    },
    {
      id: 'skills',
      kind: 'skills',
      title: 'Skills',
      visible: true,
      groups: [
        { id: 's1', label: 'Languages', items: 'Python, SQL, R' },
        { id: 's2', label: 'Machine learning', items: 'scikit-learn, XGBoost, PyTorch, causal inference, experiment design' },
        { id: 's3', label: 'Data', items: 'dbt, Airflow, Spark, BigQuery, Snowflake, Tableau' },
      ],
    },
  ],
};

// A business and finance student in the Harvard career office format: education first,
// then experience, leadership and activities, and skills and interests. Made-up people,
// schools and firms only.
const bizStudent: Resume = {
  schema: 1,
  meta: { ...DEFAULT_META, design: 'harvard' },
  basics: {
    name: 'Daniel Okafor',
    headline: '',
    email: 'daniel.okafor@example.com',
    phone: '(555) 010-5172',
    location: 'Boston, MA',
    links: [{ id: 'l1', label: 'linkedin.com/in/danielokafor', url: 'https://linkedin.com/in/danielokafor' }],
  },
  sections: [
    {
      id: 'education',
      kind: 'entries',
      variant: 'education',
      title: 'Education',
      visible: true,
      items: [
        {
          id: 'e1',
          title: 'Lakeshore University',
          subtitle: 'B.A. in Economics, Minor in Statistics. GPA 3.8/4.0',
          location: 'Austin, TX',
          date: 'May 2026',
          bullets: ['Relevant coursework: Corporate Finance, Econometrics, Financial Accounting, Game Theory, Statistics for Business'],
        },
        {
          id: 'e2',
          title: 'Lakeshore University Study Abroad',
          subtitle: 'Coursework in European Economics, Copenhagen Business Program',
          location: 'Copenhagen, Denmark',
          date: 'Jan 2025 -- May 2025',
          bullets: [],
        },
      ],
    },
    {
      id: 'experience',
      kind: 'entries',
      variant: 'experience',
      title: 'Experience',
      visible: true,
      items: [
        {
          id: 'x1',
          title: 'Summer Analyst, Investment Banking',
          subtitle: 'Granite Peak Partners',
          location: 'New York, NY',
          date: 'Jun 2025 -- Aug 2025',
          bullets: [
            'Built the operating model for a $340 million sale of a regional logistics company, used in the final bid',
            'Screened 120 potential buyers and prepared profiles of the 25 that reached the second round',
            'Wrote sections of the confidential information memorandum that went to 40 investors',
          ],
        },
        {
          id: 'x2',
          title: 'Research Assistant',
          subtitle: 'Lakeshore University, Department of Economics',
          location: 'Austin, TX',
          date: 'Sep 2024 -- Present',
          bullets: [
            'Cleaned and merged 15 years of county wage data (2.4 million rows) for a study of minimum wage effects',
            'Ran the difference-in-differences regressions in Stata and drafted the results tables for the working paper',
          ],
        },
      ],
    },
    {
      id: 'leadership',
      kind: 'entries',
      variant: 'experience',
      title: 'Leadership & Activities',
      visible: true,
      items: [
        {
          id: 'a1',
          title: 'Treasurer',
          subtitle: 'Lakeshore Student Investment Fund',
          location: 'Austin, TX',
          date: 'Sep 2024 -- Present',
          bullets: ['Manage a $180,000 student-run portfolio with 30 members; returned 11.2% in the last year against 9.8% for the benchmark'],
        },
        {
          id: 'a2',
          title: 'Volunteer Tutor',
          subtitle: 'Eastside Learning Center',
          location: 'Austin, TX',
          date: 'Jan 2023 -- Present',
          bullets: ['Tutor four high school students a week in algebra and statistics'],
        },
      ],
    },
    {
      id: 'skills',
      kind: 'skills',
      title: 'Skills & Interests',
      visible: true,
      groups: [
        { id: 's1', label: 'Technical', items: 'Excel (financial modeling), PowerPoint, Python, Stata, SQL' },
        { id: 's2', label: 'Language', items: 'English (native), Yoruba (fluent), Spanish (conversational)' },
        { id: 's3', label: 'Interests', items: 'Long-distance running, chess, West African cooking' },
      ],
    },
  ],
};

// An early-career researcher's academic CV: several pages are normal, and most of it is
// publications, grants, teaching, talks and service. Made-up people, institutions and
// journals only.
const academicPostdoc: Resume = {
  schema: 1,
  meta: { ...DEFAULT_META, design: 'academic', margin: 0.75 },
  basics: {
    name: 'Leila Haddad',
    headline: 'Postdoctoral Research Fellow in Cognitive Neuroscience',
    email: 'leila.haddad@example.edu',
    phone: '(555) 010-6640',
    location: 'Cambridge, MA',
    links: [
      { id: 'l1', label: 'leilahaddad.org', url: 'https://leilahaddad.org' },
      { id: 'l2', label: 'orcid.org/0000-0002-1825-0097', url: 'https://orcid.org/0000-0002-1825-0097' },
    ],
  },
  sections: [
    {
      id: 'appointments',
      kind: 'entries',
      variant: 'experience',
      title: 'Academic Appointments',
      visible: true,
      items: [
        {
          id: 'x1',
          title: 'Postdoctoral Research Fellow',
          subtitle: 'Ridgemont Institute of Technology, Department of Brain Sciences',
          location: 'Cambridge, MA',
          date: '2023 -- Present',
          bullets: [
            'Lead a three-year study of sleep and memory in adolescents (240 participants), funded by an early career fellowship',
            'Supervise two PhD students and four undergraduate research assistants',
          ],
        },
      ],
    },
    {
      id: 'education',
      kind: 'entries',
      variant: 'education',
      title: 'Education',
      visible: true,
      items: [
        {
          id: 'e1',
          title: 'Lakeshore University',
          subtitle: 'PhD in Neuroscience',
          location: 'Austin, TX',
          date: '2017 -- 2023',
          bullets: ['Dissertation: Sleep spindles and the consolidation of declarative memory', 'Advisor: Prof. Miriam Osei'],
        },
        {
          id: 'e2',
          title: 'Northfield College',
          subtitle: 'BSc in Biology, with honours',
          location: 'Toronto, Canada',
          date: '2013 -- 2017',
          bullets: [],
        },
      ],
    },
    {
      id: 'publications',
      kind: 'list',
      title: 'Publications',
      visible: true,
      items: [
        '**Haddad, L.**, Osei, M. and Brandt, T. (2025). Sleep spindles predict overnight memory gains in adolescents. *Journal of Sleep and Cognition*, 14(2), 211-229.',
        '**Haddad, L.** and Osei, M. (2024). A shared spindle rhythm across the cortex during deep sleep. *Neural Dynamics*, 9(1), 33-51.',
        'Brandt, T., **Haddad, L.** and Kim, J. (2023). Targeted sound cues during sleep improve vocabulary learning. *Learning and Memory Review*, 30(6), 402-418.',
        '**Haddad, L.**, Patel, R. and Osei, M. (2022). Open data from 180 overnight EEG recordings. *Scientific Data Reports*, 5, 118.',
        'Osei, M., **Haddad, L.** and Lindqvist, E. (2021). Measuring spindle density with a single electrode. *Methods in Sleep Research*, 7(3), 87-99.',
      ],
    },
    {
      id: 'grants',
      kind: 'list',
      title: 'Grants and Fellowships',
      visible: true,
      items: [
        'Early Career Research Fellowship, Lakeshore Science Foundation, $240,000, 2024 -- 2027',
        'Doctoral Dissertation Grant, Society for Sleep and Memory, $15,000, 2021',
      ],
    },
    {
      id: 'awards',
      kind: 'list',
      title: 'Awards and Honours',
      visible: true,
      items: ['Young Investigator Award, International Sleep and Memory Meeting, 2024', 'Outstanding Dissertation Prize, Lakeshore University, 2023'],
    },
    {
      id: 'teaching',
      kind: 'entries',
      variant: 'experience',
      title: 'Teaching',
      visible: true,
      items: [
        {
          id: 't1',
          title: 'Guest Lecturer, Sleep and the Brain (graduate seminar)',
          subtitle: 'Ridgemont Institute of Technology',
          location: '',
          date: '2024, 2025',
          bullets: [],
        },
        {
          id: 't2',
          title: 'Teaching Assistant, Introduction to Neuroscience',
          subtitle: 'Lakeshore University',
          location: '',
          date: '2018 -- 2020',
          bullets: ['Led weekly sections for 60 students over four semesters; rated 4.8 of 5 by students'],
        },
      ],
    },
    {
      id: 'talks',
      kind: 'list',
      title: 'Selected Talks',
      visible: true,
      items: [
        'Invited talk, Sleep and Memory Symposium, Boston, MA, 2025',
        'Oral presentation, Annual Meeting of the Society for Sleep Research, Denver, CO, 2024',
        'Poster, Cognitive Neuroscience Society Meeting, San Francisco, CA, 2023',
      ],
    },
    {
      id: 'service',
      kind: 'list',
      title: 'Service',
      visible: true,
      items: [
        'Reviewer for the Journal of Sleep and Cognition and for Neural Dynamics (12 reviews since 2022)',
        'Co-organiser, Ridgemont Sleep Research Seminar, 2024 -- Present',
      ],
    },
    {
      id: 'skills',
      kind: 'skills',
      title: 'Skills',
      visible: true,
      groups: [
        { id: 's1', label: 'Methods', items: 'EEG, polysomnography, fMRI, closed-loop auditory stimulation' },
        { id: 's2', label: 'Programming', items: 'Python, MATLAB, R' },
        { id: 's3', label: 'Languages', items: 'English, Arabic, French' },
      ],
    },
  ],
};

// An engineering student in the layout of MIT's career office samples: education, experience,
// leadership, skills, then awards and interests. Made-up people, schools and companies only.
const engStudent: Resume = {
  schema: 1,
  meta: { ...DEFAULT_META, design: 'mit' },
  basics: {
    name: 'Kenji Watanabe',
    headline: '',
    email: 'kenji.watanabe@example.edu',
    phone: '(555) 010-7391',
    location: 'Cambridge, MA',
    links: [{ id: 'l1', label: 'github.com/kenjiwatanabe', url: 'https://github.com/kenjiwatanabe' }],
  },
  sections: [
    {
      id: 'education',
      kind: 'entries',
      variant: 'education',
      title: 'Education',
      visible: true,
      items: [
        {
          id: 'e1',
          title: 'Ridgemont Institute of Technology',
          subtitle: 'Candidate for B.S. in Mechanical Engineering, GPA 4.8/5.0',
          location: 'Cambridge, MA',
          date: 'June 2027',
          bullets: [
            'Concentration in Energy Systems; Minor in Economics',
            'Relevant coursework: Thermodynamics, Fluid Mechanics, Design and Manufacturing, Control Systems, Numerical Methods',
          ],
        },
      ],
    },
    {
      id: 'experience',
      kind: 'entries',
      variant: 'experience',
      title: 'Experience',
      visible: true,
      items: [
        {
          id: 'x1',
          title: 'Mechanical Engineering Intern',
          subtitle: 'Northbridge Robotics',
          location: 'Boston, MA',
          date: 'Jun 2025 -- Aug 2025',
          bullets: [
            'Redesigned a gripper bracket in SolidWorks, cutting the part count from 9 to 4 and assembly time by 35%',
            'Ran 120 fatigue tests on the new bracket and wrote the report that cleared it for production',
          ],
        },
        {
          id: 'x2',
          title: 'Undergraduate Researcher',
          subtitle: 'Ridgemont Energy Laboratory',
          location: 'Cambridge, MA',
          date: 'Feb 2024 -- Present',
          bullets: [
            'Built a test rig that measures heat flow in battery packs and logged 2,000 hours of data',
            'Co-wrote a conference paper on passive cooling for electric vehicle batteries',
          ],
        },
      ],
    },
    {
      id: 'leadership',
      kind: 'entries',
      variant: 'experience',
      title: 'Leadership',
      visible: true,
      items: [
        {
          id: 'a1',
          title: 'Drivetrain Lead',
          subtitle: 'Formula Student Racing Team',
          location: 'Cambridge, MA',
          date: 'Sep 2024 -- Present',
          bullets: ['Lead six students designing the drivetrain of a 40 kW electric race car, which placed 3rd of 28 at the national event'],
        },
      ],
    },
    {
      id: 'skills',
      kind: 'skills',
      title: 'Skills',
      visible: true,
      groups: [
        { id: 's1', label: 'Technical', items: 'SolidWorks, ANSYS, MATLAB, Python, Arduino' },
        { id: 's2', label: 'Lab', items: 'CNC machining, 3D printing, data acquisition, thermal imaging' },
      ],
    },
    {
      id: 'awards',
      kind: 'list',
      title: 'Awards & Interests',
      visible: true,
      items: ["Dean's List, every semester", 'National Merit Scholar', 'Interests: rock climbing, jazz piano, building synthesizers'],
    },
  ],
};

// The pound sign, kept out of the source as a character (the source stays plain ASCII).
const GBP = String.fromCodePoint(0xa3);

// A CV as it is written in the UK, Europe and India: a profile, then work experience, and
// languages as a section of their own. A4 paper; two pages would be fine.
const engExperienced: Resume = {
  schema: 1,
  meta: { ...DEFAULT_META, design: 'cv', paper: 'a4', margin: 0.7, accent: '0F766E' },
  basics: {
    name: 'Eleanor Hughes',
    headline: 'Chartered Process Engineer',
    email: 'eleanor.hughes@example.com',
    phone: '+44 7700 900482',
    location: 'Manchester, UK',
    links: [{ id: 'l1', label: 'linkedin.com/in/eleanorhughes', url: 'https://linkedin.com/in/eleanorhughes' }],
  },
  sections: [
    {
      id: 'summary',
      kind: 'summary',
      title: 'Profile',
      visible: true,
      text: 'Chartered process engineer with nine years in pharmaceutical, food and water plants. I take new processes from pilot plant to full production, and I turn plant data into changes that save energy, time and waste.',
    },
    {
      id: 'experience',
      kind: 'entries',
      variant: 'experience',
      title: 'Work experience',
      visible: true,
      items: [
        {
          id: 'x1',
          title: 'Senior Process Engineer',
          subtitle: 'Fenmoor Pharmaceuticals',
          location: 'Manchester, UK',
          date: 'Mar 2022 -- Present',
          bullets: [
            'Led the scale-up of a tablet coating line from pilot plant to full production, on time and 8% under budget',
            `Cut steam use on the drying line by 18% with a heat-recovery loop, saving about ${GBP}140,000 a year`,
            "Mentor two graduate engineers and chair the site's monthly process safety review",
          ],
        },
        {
          id: 'x2',
          title: 'Process Engineer',
          subtitle: 'Harrow & Finch Foods',
          location: 'Leeds, UK',
          date: 'Sep 2018 -- Feb 2022',
          bullets: [
            'Ran more than 40 plant trials that raised the yield of the sauce line from 91% to 95%',
            'Built the HAZOP actions tracker the site still uses to close safety actions on time',
            'Commissioned two new mixing vessels with the contractor and the quality team',
          ],
        },
        {
          id: 'x3',
          title: 'Graduate Engineer',
          subtitle: 'Northfield Water',
          location: 'Sheffield, UK',
          date: 'Sep 2016 -- Aug 2018',
          bullets: [
            'Worked in operations, design and asset management on a two-year graduate scheme',
            'Modelled the sludge treatment process in Aspen Plus to plan a 20% capacity upgrade',
          ],
        },
      ],
    },
    {
      id: 'education',
      kind: 'entries',
      variant: 'education',
      title: 'Education',
      visible: true,
      items: [
        {
          id: 'e1',
          title: 'Ashdown University',
          subtitle: 'MEng in Chemical Engineering, First Class Honours',
          location: 'Birmingham, UK',
          date: '2012 -- 2016',
          bullets: ['Final-year project: a pilot-scale membrane filter for brewery waste water, awarded the department prize'],
        },
      ],
    },
    {
      id: 'skills',
      kind: 'skills',
      title: 'Skills',
      visible: true,
      groups: [
        { id: 's1', label: 'Process', items: 'Scale-up, HAZOP, P&ID review, root cause analysis, Lean and Six Sigma' },
        { id: 's2', label: 'Software', items: 'Aspen Plus, MATLAB, Python, AutoCAD Plant 3D, Minitab' },
      ],
    },
    {
      id: 'languages',
      kind: 'skills',
      title: 'Languages',
      visible: true,
      groups: [
        { id: 's3', label: 'English', items: 'Native' },
        { id: 's4', label: 'French', items: 'Professional working (C1)' },
        { id: 's5', label: 'German', items: 'Basic (A2)' },
      ],
    },
    {
      id: 'certifications',
      kind: 'list',
      title: 'Certifications',
      visible: true,
      items: ['Chartered Engineer (CEng), 2021', 'Lean Six Sigma Green Belt, 2019'],
    },
    {
      id: 'interests',
      kind: 'list',
      title: 'Interests',
      visible: true,
      items: ['Fell running, volunteering as a STEM ambassador in local schools, and restoring old bicycles'],
    },
  ],
};

// For visitors from any other field: a plain professional resume whose sample text shows
// what goes where. Not tied to a technical job on purpose.
const general: Resume = {
  schema: 1,
  meta: { ...DEFAULT_META },
  basics: {
    name: 'Alex Morgan',
    headline: 'Operations Analyst',
    email: 'alex.morgan@example.com',
    phone: '(555) 010-3368',
    location: 'Chicago, IL',
    links: [{ id: 'l1', label: 'linkedin.com/in/alexmorgan', url: 'https://linkedin.com/in/alexmorgan' }],
  },
  sections: [
    {
      id: 'summary',
      kind: 'summary',
      title: 'Summary',
      visible: true,
      text: 'Operations analyst with four years of experience improving how orders, stock and people move through a business. I turn untidy data into clear numbers and into changes a team can act on.',
    },
    {
      id: 'experience',
      kind: 'entries',
      variant: 'experience',
      title: 'Experience',
      visible: true,
      items: [
        {
          id: 'x1',
          title: 'Operations Analyst',
          subtitle: 'Northgate Logistics',
          location: 'Chicago, IL',
          date: 'Jun 2023 -- Present',
          bullets: [
            'Rebuilt the weekly demand forecast for 40 warehouses, which cut stock-outs by 23% in six months',
            'Mapped the returns process from end to end and removed four manual steps, saving the team about 30 hours a week',
            'Built the dashboard that shift managers now open each morning to plan staffing',
          ],
        },
        {
          id: 'x2',
          title: 'Business Analyst',
          subtitle: 'Fernhill Retail Group',
          location: 'Milwaukee, WI',
          date: 'Aug 2021 -- May 2023',
          bullets: [
            'Analysed pricing for 1,200 products and recommended changes that raised gross margin by 1.4 points',
            'Ran the supplier scorecard, which led to better terms with five vendors',
          ],
        },
      ],
    },
    {
      id: 'education',
      kind: 'entries',
      variant: 'education',
      title: 'Education',
      visible: true,
      items: [
        {
          id: 'e1',
          title: 'Lakeshore University',
          subtitle: 'B.A. in Economics',
          location: 'Austin, TX',
          date: '2017 -- 2021',
          bullets: [],
        },
      ],
    },
    {
      id: 'skills',
      kind: 'skills',
      title: 'Skills',
      visible: true,
      groups: [
        { id: 's1', label: 'Tools', items: 'Excel, SQL, Tableau, Power BI' },
        { id: 's2', label: 'Methods', items: 'Forecasting, process mapping, A/B testing' },
        { id: 's3', label: 'Languages', items: 'English, Spanish' },
      ],
    },
    {
      id: 'certifications',
      kind: 'list',
      title: 'Certifications',
      visible: true,
      items: ['Lean Six Sigma Green Belt, 2023'],
    },
  ],
};

export const PRESETS: Preset[] = [
  {
    id: 'swe-new-grad',
    field: 'Software engineering',
    level: 'New graduate',
    label: 'Software engineer, new graduate',
    suits: 'Students and new graduates applying for software roles. Education comes first, then internships and projects, then skills.',
    look: 'classic',
    resume: sweNewGrad,
  },
  {
    id: 'swe-2-5',
    field: 'Software engineering',
    level: '2 to 5 years',
    label: 'Software engineer, 2 to 5 years',
    suits: 'Engineers with a few years of experience. A short summary, then experience with measured results, then skills and education.',
    look: 'compact',
    resume: sweExperienced,
  },
  {
    id: 'data-0-2',
    field: 'Data science',
    level: 'Up to 2 years',
    label: 'Data scientist, up to 2 years',
    suits: 'Early-career data scientists and analysts. Experience and projects that show models, experiments and results, then education and skills.',
    look: 'modern',
    resume: dataScientist,
  },
  {
    id: 'biz-student',
    field: 'Business and finance',
    level: 'Student or new graduate',
    label: 'Business or finance, student',
    suits: 'Students and new graduates applying for business, finance and consulting roles. Education first, then experience, leadership and activities, and skills and interests.',
    look: 'harvard',
    resume: bizStudent,
  },
  {
    id: 'academic-postdoc',
    field: 'Academia and research',
    level: 'PhD or postdoc',
    label: 'Academic CV, PhD or postdoc',
    suits: 'PhD students, postdocs and early-career researchers applying for academic posts. Appointments, education, publications, grants, teaching, talks and service.',
    look: 'academic',
    resume: academicPostdoc,
  },
  {
    id: 'eng-student',
    field: 'Engineering and science',
    level: 'Student or new graduate',
    label: 'Engineering or science, student',
    suits: 'Engineering and science students and new graduates. Education first, then experience, leadership, skills, and awards and interests.',
    look: 'mit',
    resume: engStudent,
  },
  {
    id: 'eng-experienced',
    field: 'Engineering and science',
    level: '5 to 10 years',
    label: 'Engineering or science, 5 to 10 years',
    suits: 'Engineers and scientists with several years of experience, and anyone writing a CV for the UK, Europe or India. A profile, then work experience, education, skills, languages, certifications and interests.',
    look: 'cv',
    resume: engExperienced,
  },
  {
    id: 'general',
    field: 'Another field',
    // No experience levels: one example serves the whole field.
    level: '',
    label: 'Any other field',
    suits: 'Any other field. A short summary, experience with measured results, education, skills and certifications. Replace the sample text with your own.',
    look: 'classic',
    resume: general,
  },
];

// A blank start for any field: the standard sections, each with one empty item so the
// editor shows the fields to fill in. Kept out of PRESETS on purpose: the gallery, the
// pictures and most checks loop over PRESETS, and there is no picture of a blank page.
const blankResume: Resume = {
  schema: 1,
  meta: { ...DEFAULT_META },
  basics: { name: '', headline: '', email: '', phone: '', location: '', links: [] },
  sections: [
    {
      id: 'experience',
      kind: 'entries',
      variant: 'experience',
      title: 'Experience',
      visible: true,
      items: [{ id: 'x1', title: '', subtitle: '', location: '', date: '', bullets: [] }],
    },
    {
      id: 'education',
      kind: 'entries',
      variant: 'education',
      title: 'Education',
      visible: true,
      items: [{ id: 'e1', title: '', subtitle: '', location: '', date: '', bullets: [] }],
    },
    {
      id: 'skills',
      kind: 'skills',
      title: 'Skills',
      visible: true,
      groups: [{ id: 's1', label: '', items: '' }],
    },
  ],
};

export const BLANK: Preset = {
  id: 'blank',
  field: 'Another field',
  level: '',
  label: 'Start from a blank resume',
  suits: 'Any field. The standard sections, ready to fill in.',
  look: 'classic',
  resume: blankResume,
};

/** True for every example id the editor accepts from outside, the blank start included. */
export function isPresetId(id: string | null | undefined): id is string {
  return !!id && (id === BLANK.id || PRESETS.some(p => p.id === id));
}

export function getPreset(id: string): Preset {
  if (id === BLANK.id) return BLANK;
  return PRESETS.find(p => p.id === id) ?? PRESETS[0];
}

/** A deep copy, so editing never changes the preset itself. */
export function cloneResume(resume: Resume): Resume {
  return JSON.parse(JSON.stringify(resume)) as Resume;
}
