if e2.button("Delete", width="stretch", key="panel_delete"):
                delete_dialog(fid)

# ═══════════════════════════════ Insights ═══════════════════════════════
with tab_insights:
    if not n:
        st.info("Add some students to see insights.")
    else:
        df_all = pd.DataFrame(all_students)
        df_all["grade"] = df_all["marks"].apply(grade_of)
        course_scale = alt.Scale(domain=courses, range=[course_color[c] for c in courses])
        grade_scale = alt.Scale(domain=GRADES, range=[GRADE_COLORS[g] for g in GRADES])

        def style(chart):
            return (chart.configure_view(strokeWidth=0)
                    .configure_axis(labelColor=P["muted"], titleColor=P["muted"], gridColor=P["grid"],
                                    domainColor=P["line"], tickColor=P["line"], labelFont="Geist", titleFont="Geist",
                                    titleFontWeight=500)
                    .configure_legend(labelColor=P["ink2"], titleColor=P["muted"], labelFont="Geist", titleFont="Geist"))

        c1, c2 = st.columns(2, gap="medium")
        with c1:
            st.markdown('<p class="chart-title">Average marks by course</p>'
                        '<p class="chart-sub">Hover a bar for details. The line is the class average.</p>',
                        unsafe_allow_html=True)
            hover = alt.selection_point(on="mouseover", fields=["course"], empty=False)
            bars = alt.Chart(df_all).mark_bar(cornerRadiusEnd=5, size=22).encode(
                y=alt.Y("course:N", sort="-x", title=None),
                x=alt.X("mean(marks):Q", title="Average marks", scale=alt.Scale(domain=[0, 100])),
                color=alt.Color("course:N", scale=course_scale, legend=None),
                opacity=alt.condition(hover, alt.value(1), alt.value(0.75)),
                tooltip=[alt.Tooltip("course:N", title="Course"),
                         alt.Tooltip("mean(marks):Q", title="Average", format=".1f"),
                         alt.Tooltip("max(marks):Q", title="Best"),
                         alt.Tooltip("count():Q", title="Students")],
            ).add_params(hover)
            rule = alt.Chart(pd.DataFrame({"avg": [class_avg]})).mark_rule(
                color=P["ink"], strokeDash=[4, 3]).encode(x="avg:Q")
            st.altair_chart(style((bars + rule).properties(height=max(220, 46 * len(courses)), background="transparent")), theme=None)

        with c2:
            st.markdown('<p class="chart-title">Grade distribution</p>'
                        '<p class="chart-sub">How many students fall in each grade band.</p>',
                        unsafe_allow_html=True)
            gd = (df_all.groupby("grade").size().reindex(GRADES, fill_value=0)
                  .rename("students").reset_index())
            grade_chart = alt.Chart(gd).mark_bar(cornerRadiusTopLeft=5, cornerRadiusTopRight=5, size=38).encode(
                x=alt.X("grade:N", sort=GRADES, title=None, axis=alt.Axis(labelAngle=0)),
                y=alt.Y("students:Q", title="Students", axis=alt.Axis(tickMinStep=1)),
                color=alt.Color("grade:N", scale=grade_scale, legend=None),
                tooltip=[alt.Tooltip("grade:N", title="Grade"), alt.Tooltip("students:Q", title="Students")],
            )
            labels = grade_chart.mark_text(dy=-8, color=P["ink2"], font="Geist").encode(text="students:Q")
            st.altair_chart(style((grade_chart + labels).properties(height=max(220, 46 * len(courses)), background="transparent")), theme=None)

        st.markdown('<p class="chart-title" style="margin-top:18px">Age vs marks</p>'
                    '<p class="chart-sub">Click a course in the legend to highlight it. Scroll to zoom, drag to pan.</p>',
                    unsafe_allow_html=True)
        pick = alt.selection_point(fields=["course"], bind="legend")
        scatter = alt.Chart(df_all).mark_circle(size=160, stroke=P["surface"], strokeWidth=1.5).encode(
            x=alt.X("age:Q", title="Age", scale=alt.Scale(zero=False, padding=12)),
            y=alt.Y("marks:Q", title="Marks", scale=alt.Scale(domain=[0, 100])),
            color=alt.Color("course:N", scale=course_scale, title="Course"),
            opacity=alt.condition(pick, alt.value(0.95), alt.value(0.12)),
            tooltip=[alt.Tooltip("name:N", title="Name"), alt.Tooltip("id:N", title="ID"),
                     alt.Tooltip("course:N", title="Course"), alt.Tooltip("age:Q", title="Age"),
                     alt.Tooltip("marks:Q", title="Marks"), alt.Tooltip("grade:N", title="Grade")],
        ).add_params(pick).interactive()
        pass_line = alt.Chart(pd.DataFrame({"y": [60]})).mark_rule(color=P["danger"], strokeDash=[4, 3], opacity=.6).encode(y="y:Q")
        st.altair_chart(style((scatter + pass_line).properties(height=340, background="transparent")), theme=None)

# ═══════════════════════════════ Activity ═══════════════════════════════
with tab_activity:
    a1, a2, a3 = st.columns([3, 1, 1], vertical_alignment="bottom")
    a1.markdown('<p class="chart-title">API activity</p>'
                '<p class="chart-sub">Every request this app made to your FastAPI server, newest first.</p>',
                unsafe_allow_html=True)
    if n:
        export = pd.DataFrame(all_students)
        export["grade"] = export["marks"].apply(grade_of)
        a2.download_button("⬇  Export CSV", export.to_csv(index=False), "students.csv", "text/csv", width="stretch")
    if a3.button("Clear log", width="stretch"):
        st.session_state.log = []
        st.rerun()

    if st.session_state.log:
        log = pd.DataFrame(st.session_state.log)
        log["ok"] = log["status"].apply(lambda s: isinstance(s, int) and s < 400)
        log["status"] = log["status"].astype(str)  # mixes ints and "—"; keep one type for Arrow
        st.dataframe(
            log[["time", "method", "path", "status", "ms", "ok"]],
            hide_index=True,
            width="stretch",
            column_config={
                "time": st.column_config.TextColumn("Time", width="small"),
                "method": st.column_config.TextColumn("Method", width="small"),
                "path": st.column_config.TextColumn("Path", width="large"),
                "status": st.column_config.TextColumn("Status", width="small"),
                "ms": st.column_config.NumberColumn("ms", width="small"),
                "ok": st.column_config.CheckboxColumn("OK", width="small"),
            },
        )
    else:
         st.caption("No requests yet.")

