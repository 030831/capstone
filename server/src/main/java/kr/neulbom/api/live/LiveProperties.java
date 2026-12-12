package kr.neulbom.api.live;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * neulbom.live.* 설정.
 *
 * @param ticketLimitPerMinute  교사 한 명이 1분에 발급받을 수 있는 스트림 티켓 수(기본 30)
 * @param maxConnectionsPerTeacherClassroom 교사·학급 하나당 동시 연결 상한(기본 6, 넘으면 가장 오래된 연결을 닫음)
 */
@ConfigurationProperties(prefix = "neulbom.live")
public record LiveProperties(Integer ticketLimitPerMinute, Integer maxConnectionsPerTeacherClassroom) {

    public LiveProperties {
        ticketLimitPerMinute = ticketLimitPerMinute == null || ticketLimitPerMinute < 1 ? 30 : ticketLimitPerMinute;
        maxConnectionsPerTeacherClassroom = maxConnectionsPerTeacherClassroom == null
                || maxConnectionsPerTeacherClassroom < 1 ? 6 : maxConnectionsPerTeacherClassroom;
    }
}
