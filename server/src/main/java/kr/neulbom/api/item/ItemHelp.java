package kr.neulbom.api.item;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

/** 문항 도움말. seq 가 같은 빈칸의 도움말이고, 도움말이 1개뿐이면 모든 빈칸에 씁니다. */
@Entity
@Table(name = "item_helps")
public class ItemHelp {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "item_id", nullable = false)
    private Item item;

    @Column(nullable = false)
    private int seq;

    @Column(nullable = false, length = 255)
    private String text;

    protected ItemHelp() {
    }

    public ItemHelp(Item item, int seq, String text) {
        this.item = item;
        this.seq = seq;
        this.text = text;
    }

    public int getSeq() {
        return seq;
    }

    public String getText() {
        return text;
    }
}
