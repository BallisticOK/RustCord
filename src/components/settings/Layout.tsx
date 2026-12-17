/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./Layout.css";

import { Card, CardProps } from "@components/Card";
import ErrorBoundary from "@components/ErrorBoundary";
import { Heading } from "@components/Heading";
import { RightArrow } from "@components/Icons";
import { Paragraph } from "@components/Paragraph";
import { Span } from "@components/Span";
import { Switch } from "@components/Switch";
import { classNameFactory } from "@utils/css";
import { TabBar, TextInput } from "@webpack/common";
import type { ComponentType, PropsWithChildren, ReactNode } from "react";

const cl = classNameFactory("vc-settings-");

interface SectionProps extends PropsWithChildren {
    title: ReactNode;
    description?: ReactNode;
    actions?: ReactNode;
}

export function Section({ title, description, actions, children }: SectionProps) {
    return (
        <section className={cl("section")}>
            <div className={cl("section-header")}>
                <div className={cl("section-text")}>
                    <Heading tag="h3" defaultColor={false} className={cl("section-title")}>{title}</Heading>
                    {description && <Paragraph defaultColor={false} className={cl("muted")}>{description}</Paragraph>}
                </div>
                {actions && <div className={cl("buttons")}>{actions}</div>}
            </div>
            {children}
        </section>
    );
}

/** A card that holds setting rows, with a line between each of them */
export function Group({ children }: PropsWithChildren) {
    return <Card className={cl("group")}>{children}</Card>;
}

interface RowTextProps {
    title: ReactNode;
    description?: ReactNode;
    needsRestart?: boolean;
}

function RowText({ title, description, needsRestart }: RowTextProps) {
    return (
        <div className={cl("row-text")}>
            <Span size="md" weight="medium" defaultColor={false} className={cl("row-title")}>
                {title}
                {needsRestart && <Pill>Needs a restart</Pill>}
            </Span>
            {description && <Span size="sm" weight="normal" defaultColor={false} className={cl("muted")}>{description}</Span>}
        </div>
    );
}

interface SettingRowProps extends PropsWithChildren<RowTextProps> {
    /** Puts the control below the text, for wide controls like selects and sliders */
    stacked?: boolean;
    disabled?: boolean;
}

export function SettingRow({ stacked, disabled, children, ...text }: SettingRowProps) {
    return (
        <div className={cl("row", { "row-stacked": stacked, "row-disabled": disabled })}>
            <RowText {...text} />
            <div className={cl("row-control")}>{children}</div>
        </div>
    );
}

interface SwitchRowProps extends RowTextProps {
    value: boolean;
    disabled?: boolean;
    onChange(value: boolean): void;
}

export function SwitchRow({ value, onChange, disabled, ...text }: SwitchRowProps) {
    return (
        <label className={cl("row", { "row-disabled": disabled })}>
            <RowText {...text} />
            <Switch checked={value} onChange={onChange} disabled={disabled} />
        </label>
    );
}

interface ActionRowProps extends RowTextProps {
    Icon?: ComponentType<{ className?: string; }>;
    onClick(): void;
}

export function ActionRow({ Icon, onClick, ...text }: ActionRowProps) {
    return (
        <button type="button" className={cl("row", "action-row")} onClick={onClick}>
            {Icon && <Icon className={cl("row-icon")} />}
            <RowText {...text} />
            <RightArrow className={cl("row-arrow")} />
        </button>
    );
}

export function Pill({ variant, children }: PropsWithChildren<{ variant?: "positive" | "warning" | "critical"; }>) {
    return <span className={cl("pill", variant && `pill-${variant}`)}>{children}</span>;
}

interface NoticeProps extends PropsWithChildren {
    variant?: CardProps["variant"];
    title: ReactNode;
    actions?: ReactNode;
}

export function Notice({ variant = "info", title, actions, children }: NoticeProps) {
    return (
        <Card variant={variant} className={cl("notice")} role={variant === "danger" ? "alert" : "status"}>
            <div className={cl("notice-text")}>
                <Heading tag="h4">{title}</Heading>
                {children}
            </div>
            {actions && <div className={cl("buttons")}>{actions}</div>}
        </Card>
    );
}

export function EmptyState({ title, children }: PropsWithChildren<{ title: ReactNode; }>) {
    return (
        <div className={cl("empty")} role="status">
            <Heading tag="h4">{title}</Heading>
            {children}
        </div>
    );
}

interface SearchFieldProps {
    label: string;
    value: string;
    autoFocus?: boolean;
    onChange(value: string): void;
}

export function SearchField({ label, ...props }: SearchFieldProps) {
    return (
        <ErrorBoundary noop>
            <TextInput type="search" aria-label={label} placeholder={label} {...props} />
        </ErrorBoundary>
    );
}

export function Disclosure({ title, open, children }: PropsWithChildren<{ title: ReactNode; open?: boolean; }>) {
    return (
        <Card className={cl("group")}>
            <details className={cl("disclosure")} open={open}>
                <summary>{title}</summary>
                <div className={cl("disclosure-body")}>{children}</div>
            </details>
        </Card>
    );
}

interface SettingsTabsProps<T extends string | number> {
    tabs: ReadonlyArray<{ id: T; label: string; }>;
    selected: T;
    onSelect(id: T): void;
}

export function SettingsTabs<T extends string | number>({ tabs, selected, onSelect }: SettingsTabsProps<T>) {
    return (
        <TabBar type="top" look="brand" className={cl("tab-bar")} selectedItem={selected} onItemSelect={onSelect}>
            {tabs.map(({ id, label }) => (
                <TabBar.Item key={id} id={id} className={cl("tab-bar-item")}>{label}</TabBar.Item>
            ))}
        </TabBar>
    );
}
