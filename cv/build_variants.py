import re, pathlib
base = pathlib.Path('cv.html').read_text()
css = re.search(r'<style>(.*?)</style>', base, re.S).group(1).replace('url(fonts/', 'url(../fonts/')

EY = dict(
 CRM="Data Delivery Lead on a multi-$M CRM data migration for a MENA client, working on-site in Riyadh: architected data connectivity with AWS Direct Connect to the client's on-premises Cloudera",
 VOCAB="Led the design, prototyping for an AI Arabic Vocab Test &amp; presented demo to the CEO of a leading Jordanian EdTech App, targeting up to 25% engagement uplift",
 WORKIVA="Built the API integration between Databricks &amp; Workiva - public sector; performed QA testing; delivered training on executing pipelines with Azure (ADLS &amp; ADF); successful team-delivery led to a £360k contract extension",
 DASH="Product Lead - owning MVP &amp; delivery of two Rshiny dashboards, illustrating a £1bn+ procurement spend - engineering transformation logic in Python (pandas); using a Databricks pipeline",
 HR="Developed an AI use case &amp; presented to partners a £67M+ potential cost-savings via HR Chatbot Automation across the UK higher-education sector",
)
def ul(items): return "<ul>\n" + "\n".join(f"  <li>{i}</li>" for i in items) + "\n </ul>"
def proj(title, sub, tech, items):
    return f'<div class="entry">\n <div class="row"><span>{title} | <i>{sub}</i></span><i>{tech}</i></div>\n {ul(items)}\n</div>'

RESEARCH = proj("Reknit","AI Physiotherapy App","TypeScript, Next.js, MediaPipe",[
 "Built an AI physiotherapy app that tracks physio stretches and exercises with a live camera coach and real-time video feedback",
 "MediaPipe pose estimation tracks joints on webcam video, with a 0-100 form score",
 "Recorded and analysed exercise video to calibrate detection thresholds from measured joint-angle data"])
SEEDS_TECH = proj("Seeds","CRM Platform for Tutoring","Next.js, Node.js, PostgreSQL, Stripe",[
 "Built a booking, billing and payouts platform for tutoring: Next.js front end, Node.js API, PostgreSQL",
 "Integrated Stripe (payments, tutor payouts, webhooks) and Cal.com scheduling"])
SEEDS_PROD = proj("Seeds","CRM Platform for Tutoring","Next.js, Node.js, PostgreSQL, Stripe",[
 "Product owner and developer of a booking, billing and payouts platform for tutoring",
 "Integrated Stripe (payments, tutor payouts, webhooks) and Cal.com scheduling",
 "Wrote the Jira backlog (epics, user stories, acceptance criteria) and ran UAT across 7 user journeys"])
SEEDS_DELIV = proj("Seeds","CRM Platform for Tutoring","Next.js, Node.js, PostgreSQL, Stripe",[
 "Product owner and developer of a booking, billing and payouts platform for tutoring, integrating Stripe and Cal.com",
 "Wrote the Jira backlog (epics, user stories, acceptance criteria) and ran UAT across 7 user journeys"])
SEEDS_PD = proj("Seeds","CRM Platform for Tutoring","Next.js, Node.js, PostgreSQL, Stripe",[
 "Product owner and developer of a consumer booking, billing and payouts platform for tutoring",
 "Integrated Stripe (payments, tutor payouts, webhooks) and Cal.com scheduling",
 "Wrote the Jira backlog (epics, user stories, acceptance criteria) and ran UAT across 7 user journeys, including mobile",
 "Built an admin revenue dashboard; used an AI-assisted UX and conversion-funnel review to find and fix signup and booking blockers"])
BOOK_TECH = proj("AI/ML Book Recommendation App","NLP Recommender System","Python, scikit-learn, Streamlit",[
 "Built a recommendation engine using TF-IDF vectorisation and cosine similarity, achieving 80% match accuracy",
 "Cleaned and normalised raw text (deduplication, feature extraction); built a data pipeline for 11,000+ books",
 "Deployed as a real-time Streamlit web app for book search"])
BOOK_ONE = proj("AI/ML Book Recommendation App","NLP Recommender System","Python, scikit-learn, Streamlit",[
 "Built a TF-IDF recommender (80% match accuracy) over 11,000+ books, deployed on Streamlit"])


RESEARCH_SHORT = proj("Reknit","AI Physiotherapy App","TypeScript, Next.js, MediaPipe",[
 "Created an AI physiotherapy app that tracks physio stretches and exercises with a live camera coach and real-time video feedback",
 "MediaPipe pose estimation tracks joints on webcam video, with a 0-100 form score"])

BOOK_SALLA = proj("AI/ML Book Recommendation App","NLP Recommender System","Python, scikit-learn, Streamlit",[
 "Developed a recommendation engine using TF-IDF vectorisation and cosine similarity, achieving 80% match accuracy",
 "Normalised raw text and engineered a data pipeline for 11,000+ books; deployed as a real-time Streamlit web app for book search"])

SEEDS_SALLA = proj("Seeds","CRM Platform for Tutoring","Next.js, Node.js, PostgreSQL, Stripe",[
 "Product owner and developer of a consumer booking, billing and payouts platform for tutoring, integrating Stripe and Cal.com",
 "Managed Jira backlog (epics, user stories, acceptance criteria) and ran UAT across 7 user journeys, including mobile",
 "Delivered an admin revenue dashboard, highlighting key financial and operational metrics for the CEO"])

def page(ey_order, projects, skills_extra="", skills_first=None, tweak="li{margin-bottom:1.5px}.entry{margin-bottom:4px}h2{margin:8px 0 3px}body{padding:9mm 16mm 5mm}p{margin-bottom:1.5px}"):
    ey = ul([EY[k] for k in ey_order])
    skills = skills_first or [
     '<p><b>Certifications</b>: Microsoft Azure Fundamentals (AZ-900), Databricks Fundamentals, DataCamp MLOps</p>',
     '<p><b>Programming/ML</b>: Python, SQL, R, Pandas, Scikit-learn, PyTorch, XGBoost, LLM/RAG</p>',
     '<p><b>Data/Backend</b>: PostgreSQL, Node.js, Databricks, Azure (ADLS, ADF), AWS (Direct Connect, S3), Cloudera, REST APIs</p>',
     '<p><b>Deployment/BI</b>: Docker, Git, A/B Testing, Power BI, R Shiny, Streamlit, Matplotlib</p>']
    return f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Azeem Omar-Mufti - CV</title>
<style>{css}{tweak}</style></head><body>
<h1>Azeem Omar-Mufti</h1>
<div class="contact">+44 7950 239982 | AzeemOmar-Mufti@outlook.com | <u>Linkedin.com/in/aomufti</u> | <u>Github.com/aomarmufti</u></div>
<h2>Education</h2>
<div class="row"><span>King's College London</span><span>London, UK</span></div>
<div class="row"><i>BSc Mathematics with Management and Finance - First Class Honours (73%)</i><i>Sep 2019 – Aug 2022</i></div>
<ul><li>Python for Numerical Methods, Statistical Modelling (R), Econometrics (Stata)</li></ul>
<h2>Experience</h2>
<div class="entry">
 <div class="row"><span>Ernst &amp; Young</span><span>London, UK</span></div>
 <div class="row"><i>Senior Technology Consultant - AI &amp; Data</i><i>Sep 2022 – Present</i></div>
 {ey}
</div>
<div class="entry">
 <div class="row"><span>Deloitte</span><span>London, UK</span></div>
 <div class="row"><i>Intern</i><i>June 2021 – July 2021</i></div>
 <ul><li>Evaluated AI/ML automation approaches to streamline tax computations for S&amp;P 500 clients</li></ul>
</div>
<div class="entry">
 <div class="row"><span>Tutorvise</span><span>Reading, UK</span></div>
 <div class="row"><i>Founder</i><i>Jan 2021 – Present</i></div>
 <ul>
  <li>Founded and scaled an online GCSE &amp; A-Level tuition platform (ages 12-18): 1,000+ hours delivered, with A*/A results and admissions to LSE and KCL</li>
  <li>Built the website (JavaScript/HTML/CSS) with Stripe payments; recruited, led and mentored 12+ tutors</li>
 </ul>
</div>
<h2>Projects</h2>
{projects}
<h2>Certs &amp; Technical Skills</h2>
{chr(10).join(skills)}
{skills_extra}
<h2>Interests &amp; Other Skills</h2>
<p><b>Languages</b>: English (Native), Urdu/Hindi (Fluent) &amp; Arabic (Intermediate)</p>
<p><b>Running</b>: Ran Half-Marathon, raising £500+ for Medical Aid for Palestinians</p>
<p><b>Volunteering</b>: Fundraised £1300+ to sponsor 3 Syrian orphans; Climbed O2 London for a Ghana medical deployment</p>
<p><b>Berkshire Chess</b>: Finalist at the GigaFinals and key team member in other national tournaments</p>
<p><b>Other Interests</b>: Avid football &amp; cricket fan, swimming, running and podcast hosting</p>
</body></html>'''

V = {
 'AI_Engineer': page(['DASH','CRM','VOCAB','HR','WORKIVA'], BOOK_TECH+"\n"+RESEARCH+"\n"+SEEDS_TECH),
 'Product_Manager': page(['DASH','CRM','VOCAB','HR','WORKIVA'], SEEDS_PROD+"\n"+RESEARCH+"\n"+BOOK_ONE,
     skills_extra='<p><b>Product</b>: Jira, user stories, UAT, MVP scoping, stakeholder presentations, Claude Code</p>'),
 'Product_Development_Manager': page(['DASH','CRM','VOCAB','HR','WORKIVA'], SEEDS_PD+"\n"+RESEARCH,
     skills_extra='<p><b>Product</b>: Jira, user stories, UAT, MVP scoping, UX and funnel review, stakeholder presentations, Claude Code</p>'),
 'Product_Manager_Ecommerce': page(['DASH','CRM','VOCAB','HR','WORKIVA'], SEEDS_SALLA+"\n"+RESEARCH_SHORT+"\n"+BOOK_SALLA,
     tweak="li{margin-bottom:1px}.entry{margin-bottom:3px}h2{margin:6px 0 2px}body{padding:7mm 15mm 4mm;line-height:1.2}p{margin-bottom:1px}a{color:#000;text-decoration:underline}",
     skills_extra='<p><b>Product</b>: Jira, user stories, UAT, MVP scoping, UX and funnel review, C-suite/Board engagement</p>'),
 'Senior_Product_Owner': page(['DASH','CRM','VOCAB','HR','WORKIVA'], SEEDS_PD+"\n"+RESEARCH_SHORT+"\n"+BOOK_ONE,
     tweak="li{margin-bottom:1px}.entry{margin-bottom:3px}h2{margin:6px 0 2px}body{padding:7mm 15mm 4mm;line-height:1.2}p{margin-bottom:1px}",
     skills_extra='<p><b>Product</b>: Jira, user stories, acceptance criteria, UAT, UX and funnel review, C-suite/Board engagement</p>'),
 'AI_Applications_Engineer': page(['WORKIVA','CRM','DASH','VOCAB','HR'], RESEARCH+"\n"+BOOK_TECH+"\n"+SEEDS_TECH,
     tweak="li{margin-bottom:1px}.entry{margin-bottom:3px}h2{margin:6px 0 2px}body{padding:7mm 15mm 4mm;line-height:1.2}p{margin-bottom:1px}"),
 'Solutions_Consultant': page(['VOCAB','CRM','WORKIVA','HR','DASH'], RESEARCH_SHORT+"\n"+SEEDS_DELIV+"\n"+BOOK_ONE,
     skills_extra='<p><b>Consulting</b>: client-facing delivery, solution demos, client training, C-suite/Board engagement</p>'),
 'AI_Engineer_Saudi': page(['VOCAB','HR','WORKIVA','DASH','CRM'], BOOK_TECH+"\n"+RESEARCH+"\n"+SEEDS_TECH,
     tweak="li{margin-bottom:1px}.entry{margin-bottom:3px}h2{margin:6px 0 2px}body{padding:7mm 15mm 4mm;line-height:1.2}p{margin-bottom:1px}"),
 'Applied_AI_Engineer': page(['WORKIVA','VOCAB','CRM','HR','DASH'], RESEARCH+"\n"+SEEDS_TECH+"\n"+BOOK_TECH,
     tweak="li{margin-bottom:1px}.entry{margin-bottom:3px}h2{margin:6px 0 2px}body{padding:7mm 15mm 4mm;line-height:1.2}p{margin-bottom:1px}"),
 'Solutions_Engineer': page(['CRM','WORKIVA','VOCAB','HR','DASH'], SEEDS_TECH+"\n"+RESEARCH_SHORT+"\n"+BOOK_ONE,
     skills_extra='<p><b>Consulting</b>: client-facing delivery, solution demos, client training, C-suite/Board engagement</p>'),
 'People_Data_Lead': page(['DASH','HR','VOCAB','WORKIVA','CRM'], BOOK_TECH+"\n"+RESEARCH_SHORT+"\n"+SEEDS_PD,
     tweak="li{margin-bottom:1px}.entry{margin-bottom:3px}h2{margin:6px 0 2px}body{padding:7mm 15mm 4mm;line-height:1.2}p{margin-bottom:1px}"),
 'Product_Manager_Kutlerri': page(['DASH','VOCAB','HR','CRM','WORKIVA'], SEEDS_PD+"\n"+RESEARCH_SHORT+"\n"+BOOK_ONE,
     tweak="li{margin-bottom:1px}.entry{margin-bottom:3px}h2{margin:6px 0 2px}body{padding:7mm 15mm 4mm;line-height:1.2}p{margin-bottom:1px}",
     skills_extra='<p><b>Product</b>: Jira, user stories, acceptance criteria, UAT, UX and funnel review, C-suite/Board engagement</p>'),
 'Senior_Product_Engineer': page(['WORKIVA','CRM','DASH','VOCAB','HR'], SEEDS_TECH+"\n"+RESEARCH+"\n"+BOOK_TECH,
     tweak="li{margin-bottom:1px}.entry{margin-bottom:3px}h2{margin:6px 0 2px}body{padding:7mm 15mm 4mm;line-height:1.2}p{margin-bottom:1px}"),
 'Product_Manager_LegitFit': page(['DASH','VOCAB','HR','CRM','WORKIVA'], RESEARCH_SHORT+"\n"+SEEDS_PD+"\n"+BOOK_ONE,
     tweak="li{margin-bottom:1px}.entry{margin-bottom:3px}h2{margin:6px 0 2px}body{padding:7mm 15mm 4mm;line-height:1.2}p{margin-bottom:1px}",
     skills_extra='<p><b>Product</b>: Jira, user stories, acceptance criteria, UAT, UX and funnel review, C-suite/Board engagement</p>'),
 'Delivery_Program_Manager': page(['DASH','CRM','VOCAB','HR','WORKIVA'], RESEARCH+"\n"+SEEDS_DELIV+"\n"+BOOK_ONE,
     skills_extra='<p><b>Delivery</b>: Jira, UAT, client-facing delivery, client training, stakeholder presentations</p>'),
}
GEN = [('Product Lead - owning MVP', 'Product Manager - owning MVP'), ('<span>Seeds | <i>CRM Platform for Tutoring</i></span>', '<span>Seeds | <i>CRM Platform for Tutoring</i> | <a href="https://www.seedsinstitute.co.uk">www.seedsinstitute.co.uk</a></span>'), ('<span>Reknit | <i>AI Physiotherapy App</i></span>', '<span>Reknit | <i>AI Physiotherapy App</i> | <a href="https://www.reknit.co.uk">www.reknit.co.uk</a></span>'), ('<p><b>Data/Backend</b>: PostgreSQL, Node.js, Databricks, Azure (ADLS, ADF), AWS (Direct Connect, S3), Cloudera, REST APIs</p>', '<p><b>Cloud/Data</b>: Databricks, Azure (ADLS, ADF), AWS, PostgreSQL</p>'), ('<b>Volunteering</b>: Fundraised', '<b>Volunteering</b>: Volunteer at Roots Academy UK; fundraised'), ('; Climbed O2', '; climbed O2'), ('Built the website (JavaScript', 'Coded the website (JavaScript'), ('English (Native), Urdu/Hindi (Fluent) &amp; Arabic (Intermediate)', 'English (Native), Arabic (Intermediate) &amp; Urdu/Hindi (Fluent)'), ('Built an AI physiotherapy app', 'Created an AI physiotherapy app'), ('Wrote the Jira backlog', 'Managed Jira backlog'), ('Built an admin revenue dashboard; used an AI-assisted UX and conversion-funnel review to find and fix signup and booking blockers', 'Delivered an admin revenue dashboard, highlighting key financial and operational metrics for the CEO'), ('Built a recommendation engine using', 'Developed a recommendation engine using'), ('Cleaned and normalised raw text (deduplication, feature extraction); built a data pipeline', 'Normalised raw text (deduplication, feature extraction); engineered a data pipeline'), ('Built a TF-IDF recommender', 'Developed a TF-IDF recommender'), ('stakeholder presentations, Claude Code', 'C-suite/Board engagement'), ('stakeholder presentations', 'C-suite/Board engagement')]
for _k in V:
    for a,b in GEN: V[_k]=V[_k].replace(a,b)
V['Product_Manager_Kutlerri']=V['Product_Manager_Kutlerri'].replace('owning MVP &amp; delivery of two Rshiny','owning MVP &amp; Agile delivery of two Rshiny')
V['Product_Manager_LegitFit']=V['Product_Manager_LegitFit'].replace('owning MVP &amp; delivery of two Rshiny','owning MVP &amp; Agile delivery of two Rshiny')
V['Senior_Product_Owner']=V['Senior_Product_Owner'].replace('owning MVP &amp; delivery of two Rshiny','owning MVP &amp; Agile delivery of two Rshiny')
V['AI_Applications_Engineer']=V['AI_Applications_Engineer'].replace('AWS, PostgreSQL</p>','AWS, PostgreSQL, REST APIs</p>')
V['AI_Engineer_Saudi']=V['AI_Engineer_Saudi'].replace('AWS, PostgreSQL</p>','AWS, PostgreSQL, REST APIs</p>')
V['Applied_AI_Engineer']=V['Applied_AI_Engineer'].replace('AWS, PostgreSQL</p>','AWS, PostgreSQL, REST APIs</p>')
V['Solutions_Engineer']=V['Solutions_Engineer'].replace('AWS, PostgreSQL</p>','AWS, PostgreSQL, REST APIs</p>')
V['Senior_Product_Engineer']=V['Senior_Product_Engineer'].replace('AWS, PostgreSQL</p>','AWS, PostgreSQL, REST APIs</p>')
for name, html in V.items():
    pathlib.Path(f'variants/{name}.html').write_text(html)
print(list(V))
